/*
 * SYNAPTRA - QNX 8.0 Embedded Vehicle Telemetry & Anomaly Monitor
 * Target: QNX Neutrino RTOS 8.0 (x86_64 / aarch64le)
 */

#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <time.h>
#include <unistd.h>
#include <sys/socket.h>
#include <netinet/in.h>
#include <arpa/inet.h>

#ifdef __QNXNTO__
#include <sys/slog2.h>
static slog2_buffer_t g_slog_buf = NULL;
#endif

#define RING_BUFFER_SIZE 32
#define PAYLOAD_MAX 512

typedef struct {
    char vehicle_id[32];
    double engine_temp_c;
    double battery_voltage_v;
    double oil_pressure_kpa;
    double vibration_mms;
    char source[24];
    char severity[16];
    char abnormal_param[32];
    char description[160];
    long timestamp_sec;
} TelemetryEvent;

static TelemetryEvent g_retry_ring[RING_BUFFER_SIZE];
static int g_ring_head = 0;
static int g_ring_count = 0;

static void qnx_log(int level, const char *msg) {
#ifdef __QNXNTO__
    if (g_slog_buf) {
        slog2f(g_slog_buf, 0, level, "%s", msg);
    }
#else
    (void)level;
#endif
    printf("[QNX-MONITOR] %s\n", msg);
}

static void classify_telemetry(TelemetryEvent *ev) {
    strcpy(ev->severity, "NORMAL");
    strcpy(ev->abnormal_param, "none");
    strcpy(ev->description, "All monitored vehicle parameters within configured thresholds.");

    if (ev->engine_temp_c >= 110.0) {
        strcpy(ev->severity, "CRITICAL");
        strcpy(ev->abnormal_param, "engine_temp_c");
        snprintf(ev->description, sizeof(ev->description),
                 "Engine overheating detected (%.1f C >= 110.0 C)", ev->engine_temp_c);
    } else if (ev->oil_pressure_kpa <= 120.0) {
        strcpy(ev->severity, "CRITICAL");
        strcpy(ev->abnormal_param, "oil_pressure_kpa");
        snprintf(ev->description, sizeof(ev->description),
                 "Critical low oil pressure (%.1f kPa <= 120.0 kPa)", ev->oil_pressure_kpa);
    } else if (ev->engine_temp_c >= 98.0) {
        strcpy(ev->severity, "WARNING");
        strcpy(ev->abnormal_param, "engine_temp_c");
        snprintf(ev->description, sizeof(ev->description),
                 "Elevated engine temperature (%.1f C >= 98.0 C)", ev->engine_temp_c);
    } else if (ev->battery_voltage_v <= 11.8) {
        strcpy(ev->severity, "WARNING");
        strcpy(ev->abnormal_param, "battery_voltage_v");
        snprintf(ev->description, sizeof(ev->description),
                 "Low battery voltage (%.2f V <= 11.8 V)", ev->battery_voltage_v);
    } else if (ev->vibration_mms >= 7.5) {
        strcpy(ev->severity, "WARNING");
        strcpy(ev->abnormal_param, "vibration_mms");
        snprintf(ev->description, sizeof(ev->description),
                 "Elevated chassis/engine vibration (%.2f mm/s >= 7.5 mm/s)", ev->vibration_mms);
    }
}

static void enqueue_retry(const TelemetryEvent *ev) {
    int idx = (g_ring_head + g_ring_count) % RING_BUFFER_SIZE;
    if (g_ring_count == RING_BUFFER_SIZE) {
        g_ring_head = (g_ring_head + 1) % RING_BUFFER_SIZE;
    } else {
        g_ring_count++;
    }
    g_retry_ring[idx] = *ev;
}

static int send_http_event(const char *host, int port, const TelemetryEvent *ev) {
    int sock = socket(AF_INET, SOCK_STREAM, 0);
    if (sock < 0) return -1;

    struct sockaddr_in addr;
    memset(&addr, 0, sizeof(addr));
    addr.sin_family = AF_INET;
    addr.sin_port = htons((uint16_t)port);
    if (inet_pton(AF_INET, host, &addr.sin_addr) <= 0) {
        close(sock);
        return -1;
    }

    if (connect(sock, (struct sockaddr *)&addr, sizeof(addr)) < 0) {
        close(sock);
        return -1;
    }

    char body[PAYLOAD_MAX];
    int blen = snprintf(
        body, sizeof(body),
        "{\"vehicleId\":\"%s\",\"engineTempC\":%.2f,\"batteryVoltageV\":%.2f,"
        "\"oilPressureKpa\":%.2f,\"vibrationMms\":%.2f,\"source\":\"%s\","
        "\"severity\":\"%s\",\"abnormalParam\":\"%s\",\"description\":\"%s\","
        "\"qnxRuntime\":\"QNX_8_0\"}",
        ev->vehicle_id, ev->engine_temp_c, ev->battery_voltage_v,
        ev->oil_pressure_kpa, ev->vibration_mms, ev->source,
        ev->severity, ev->abnormal_param, ev->description
    );

    char req[PAYLOAD_MAX + 256];
    int rlen = snprintf(
        req, sizeof(req),
        "POST /api/qnx/telemetry HTTP/1.1\r\n"
        "Host: %s:%d\r\n"
        "Content-Type: application/json\r\n"
        "Content-Length: %d\r\n"
        "Connection: close\r\n\r\n%s",
        host, port, blen, body
    );

    ssize_t sent = send(sock, req, (size_t)rlen, 0);
    close(sock);
    return (sent == rlen) ? 0 : -1;
}

static void flush_retries(const char *host, int port) {
    while (g_ring_count > 0) {
        if (send_http_event(host, port, &g_retry_ring[g_ring_head]) != 0) {
            break;
        }
        g_ring_head = (g_ring_head + 1) % RING_BUFFER_SIZE;
        g_ring_count--;
    }
}

int main(int argc, char **argv) {
#ifdef __QNXNTO__
    slog2_buffer_set_config_t buffer_config;
    slog2_buffer_t buffer_handle;
    buffer_config.buffer_set_name = "synaptra_qnx_monitor";
    buffer_config.num_buffers = 1;
    buffer_config.verbosity_level = SLOG2_INFO;
    buffer_config.buffer_config[0].buffer_name = "telemetry";
    buffer_config.buffer_config[0].num_pages = 4;
    if (slog2_register(&buffer_config, &buffer_handle, 0) == 0) {
        g_slog_buf = buffer_handle;
    }
#endif

    const char *host = (argc > 1) ? argv[1] : "10.0.2.2";
    int port = (argc > 2) ? atoi(argv[2]) : 5050;

    qnx_log(5, "SYNAPTRA QNX 8.0 Vehicle Monitor started");

    TelemetryEvent ev;
    memset(&ev, 0, sizeof(ev));
    strcpy(ev.vehicle_id, "VH-101");
    ev.engine_temp_c = 114.5;
    ev.battery_voltage_v = 12.4;
    ev.oil_pressure_kpa = 240.0;
    ev.vibration_mms = 4.2;
    strcpy(ev.source, "SIMULATED");
    ev.timestamp_sec = (long)time(NULL);

    classify_telemetry(&ev);
    flush_retries(host, port);
    if (send_http_event(host, port, &ev) != 0) {
        enqueue_retry(&ev);
        qnx_log(3, "Backend unreachable; buffered telemetry event in local ring buffer");
    } else {
        qnx_log(5, "Telemetry event delivered to SYNAPTRA backend");
    }

    return 0;
}
