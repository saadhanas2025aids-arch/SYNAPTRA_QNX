CC = qcc
TARGET = -Vgcc_ntox86_64
CFLAGS = $(TARGET) -O2 -Wall -Wextra -D_QNX_SOURCE
LDFLAGS = $(TARGET) -lslog2 -lsocket

all: build/synaptra_qnx_monitor

build/synaptra_qnx_monitor: src/synaptra_qnx_monitor.c
	@mkdir -p build
	$(CC) $(CFLAGS) src/synaptra_qnx_monitor.c -o build/synaptra_qnx_monitor $(LDFLAGS)

clean:
	rm -rf build
