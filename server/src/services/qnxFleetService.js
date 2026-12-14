import {
  AgentLog,
  Budget,
  Inventory,
  Vehicle,
  VehicleIncident,
  VehicleTelemetry,
  Vendor,
} from '../models/index.js';

export const DEFAULT_THRESHOLDS = {
  engineTempC: { warning: 98.0, critical: 110.0, unit: '°C' },
  batteryVoltageV: { warningLow: 11.8, criticalLow: 11.0, unit: 'V' },
  oilPressureKpa: { warningLow: 170.0, criticalLow: 120.0, unit: 'kPa' },
  vibrationMms: { warning: 7.5, critical: 12.0, unit: 'mm/s' },
};

export function classifyTelemetryReadings(reading, thresholds = DEFAULT_THRESHOLDS) {
  const { engineTempC, batteryVoltageV, oilPressureKpa, vibrationMms } = reading;
  if (engineTempC >= thresholds.engineTempC.critical) {
    return {
      severity: 'CRITICAL',
      abnormalParam: 'engineTempC',
      description: `Engine overheating detected (${engineTempC}°C >= ${thresholds.engineTempC.critical}°C)`,
    };
  }
  if (oilPressureKpa <= thresholds.oilPressureKpa.criticalLow) {
    return {
      severity: 'CRITICAL',
      abnormalParam: 'oilPressureKpa',
      description: `Critical low oil pressure (${oilPressureKpa} kPa <= ${thresholds.oilPressureKpa.criticalLow} kPa)`,
    };
  }
  if (batteryVoltageV <= thresholds.batteryVoltageV.criticalLow) {
    return {
      severity: 'CRITICAL',
      abnormalParam: 'batteryVoltageV',
      description: `Critical low battery voltage (${batteryVoltageV}V <= ${thresholds.batteryVoltageV.criticalLow}V)`,
    };
  }
  if (vibrationMms >= thresholds.vibrationMms.critical) {
    return {
      severity: 'CRITICAL',
      abnormalParam: 'vibrationMms',
      description: `Critical chassis/engine vibration (${vibrationMms} mm/s >= ${thresholds.vibrationMms.critical} mm/s)`,
    };
  }
  if (engineTempC >= thresholds.engineTempC.warning) {
    return {
      severity: 'WARNING',
      abnormalParam: 'engineTempC',
      description: `Elevated engine temperature (${engineTempC}°C >= ${thresholds.engineTempC.warning}°C)`,
    };
  }
  if (batteryVoltageV <= thresholds.batteryVoltageV.warningLow) {
    return {
      severity: 'WARNING',
      abnormalParam: 'batteryVoltageV',
      description: `Low battery voltage (${batteryVoltageV}V <= ${thresholds.batteryVoltageV.warningLow}V)`,
    };
  }
  if (oilPressureKpa <= thresholds.oilPressureKpa.warningLow) {
    return {
      severity: 'WARNING',
      abnormalParam: 'oilPressureKpa',
      description: `Low oil pressure (${oilPressureKpa} kPa <= ${thresholds.oilPressureKpa.warningLow} kPa)`,
    };
  }
  if (vibrationMms >= thresholds.vibrationMms.warning) {
    return {
      severity: 'WARNING',
      abnormalParam: 'vibrationMms',
      description: `Elevated vibration (${vibrationMms} mm/s >= ${thresholds.vibrationMms.warning} mm/s)`,
    };
  }
  return {
    severity: 'NORMAL',
    abnormalParam: 'none',
    description: 'All monitored vehicle parameters within configured thresholds.',
  };
}

export async function runVehicleIncidentOrchestration(incident) {
  const [invItems, vendors, vehicles, budgets] = await Promise.all([
    Inventory.find({}).limit(20).lean(),
    Vendor.find({}).limit(15).lean(),
    Vehicle.find({}).limit(20).lean(),
    Budget.find({}).limit(5).lean(),
  ]);

  const partKeyword =
    incident.abnormalParam === 'engineTempC'
      ? 'coolant'
      : incident.abnormalParam === 'batteryVoltageV'
        ? 'battery'
        : incident.abnormalParam === 'oilPressureKpa'
          ? 'oil'
          : 'sensor';

  const matchingParts = invItems.filter((i) =>
    String(i.materialName || i.name || '').toLowerCase().includes(partKeyword)
  );
  const availablePartsCount = matchingParts.reduce((s, p) => s + Number(p.availableQty || p.quantity || 0), 0);

  const operations = {
    agent: 'Operations Agent',
    disruptionLevel: incident.severity === 'CRITICAL' ? 'HIGH' : 'MODERATE',
    estimatedDowntimeHours: incident.severity === 'CRITICAL' ? 12 : 4,
    recommendation:
      incident.severity === 'CRITICAL'
        ? `Immediate pull-over & maintenance dispatch for ${incident.vehicleId} due to ${incident.abnormalParam}.`
        : `Schedule preventive inspection for ${incident.vehicleId} at next depot stop.`,
  };

  const inventory = {
    agent: 'Inventory Agent',
    checkedKeyword: partKeyword,
    matchingItems: matchingParts.length,
    availableUnits: availablePartsCount,
    shortageDetected: availablePartsCount === 0,
    summary:
      availablePartsCount > 0
        ? `${availablePartsCount} spare unit(s) available in warehouse.`
        : `No direct '${partKeyword}' spare parts in stock; procurement required.`,
  };

  const topVendors = vendors.slice(0, 3).map((v) => ({
    vendorId: v.vendorId || String(v._id),
    name: v.name,
    reliability: v.reliabilityScore ?? 0.9,
  }));

  const procurement = {
    agent: 'Procurement Agent',
    candidateSuppliers: topVendors,
    recommendedSupplier: topVendors[0]?.name || 'Emergency Spot Vendor',
    summary: `Identified ${topVendors.length} qualified supplier(s) for rapid spare-part fulfillment.`,
  };

  const backupVehicles = vehicles.filter((v) => v.vehicleId !== incident.vehicleId && v.status !== 'maintenance');
  const transport = {
    agent: 'Transport Agent',
    backupVehiclesAvailable: backupVehicles.length,
    recommendedBackup: backupVehicles[0]?.vehicleId || 'External Carrier',
    summary:
      backupVehicles.length > 0
        ? `Reassign active route to backup vehicle ${backupVehicles[0].vehicleId} and dispatch service van.`
        : `No idle fleet vehicle available; arrange third-party recovery & spare-part courier.`,
  };

  const repairCost = incident.severity === 'CRITICAL' ? 42000 : 12000;
  const downtimeCost = operations.estimatedDowntimeHours * 2500;
  const totalBudget = budgets.reduce((s, b) => s + Number(b.allocated || b.amount || 500000), 0);
  const finance = {
    agent: 'Finance Agent',
    estimatedRepairCostINR: repairCost,
    estimatedDowntimeCostINR: downtimeCost,
    totalImpactINR: repairCost + downtimeCost,
    withinMaintenanceBudget: repairCost + downtimeCost < totalBudget,
    summary: `Estimated total impact ₹${(repairCost + downtimeCost).toLocaleString('en-IN')} (repair + downtime).`,
  };

  const orchestrator = {
    agent: 'Orchestrator Agent',
    coordinatedAction: `${operations.recommendation} ${transport.summary}`,
    requiresHumanApproval: incident.severity === 'CRITICAL' || incident.severity === 'WARNING',
    confidence: 0.92,
  };

  const agentResponses = { operations, inventory, procurement, transport, finance, orchestrator };

  await AgentLog.create({
    agentName: 'Orchestrator',
    action: 'QNX_VEHICLE_INCIDENT_ORCHESTRATION',
    orderId: incident.incidentId,
    details: `${incident.vehicleId} [${incident.severity}] ${incident.description}`,
    status: 'success',
  }).catch(() => {});

  return agentResponses;
}

export async function ingestVehicleTelemetry(payload) {
  const {
    vehicleId,
    engineTempC,
    batteryVoltageV,
    oilPressureKpa,
    vibrationMms,
    engineRpm = 1800,
    source = 'SIMULATED',
    provenance = '',
    qnxRuntime = 'QNX_8_0',
    timestamp,
  } = payload;

  const vehicle = await Vehicle.findOne({ vehicleId });
  if (!vehicle) {
    const err = new Error(`Unknown vehicleId: ${vehicleId}`);
    err.status = 404;
    throw err;
  }

  const classification = classifyTelemetryReadings({
    engineTempC,
    batteryVoltageV,
    oilPressureKpa,
    vibrationMms,
  });

  const telemetry = await VehicleTelemetry.create({
    vehicleId,
    timestamp: timestamp ? new Date(timestamp) : new Date(),
    engineTempC,
    batteryVoltageV,
    oilPressureKpa,
    vibrationMms,
    engineRpm,
    source,
    provenance,
    qnxRuntime,
    severity: classification.severity,
    abnormalParam: classification.abnormalParam,
    detectionMethod: 'CONFIGURABLE_THRESHOLD',
  });

  let incident = null;
  let deduplicated = false;

  if (classification.severity === 'WARNING' || classification.severity === 'CRITICAL') {
    const thirtySecondsAgo = new Date(Date.now() - 30000);
    const existing = await VehicleIncident.findOne({
      vehicleId,
      abnormalParam: classification.abnormalParam,
      severity: classification.severity,
      timestamp: { $gte: thirtySecondsAgo },
    });

    if (existing) {
      incident = existing;
      deduplicated = true;
    } else {
      const incidentId = `INC-${vehicleId}-${Date.now()}`;
      const draft = {
        incidentId,
        vehicleId,
        timestamp: telemetry.timestamp,
        severity: classification.severity,
        abnormalParam: classification.abnormalParam,
        sensorValues: { engineTempC, batteryVoltageV, oilPressureKpa, vibrationMms, engineRpm },
        source,
        detectionMethod: 'CONFIGURABLE_THRESHOLD',
        description: classification.description,
      };
      const agentResponses = await runVehicleIncidentOrchestration(draft);
      incident = await VehicleIncident.create({
        ...draft,
        agentResponses,
        approvalStatus: 'PENDING_APPROVAL',
      });
    }
  }

  return { telemetry, incident, deduplicated, classification };
}

export async function importRecordedDataset(records, datasetName = 'Recorded Telemetry Dataset') {
  const results = [];
  for (const row of records) {
    const res = await ingestVehicleTelemetry({
      ...row,
      source: 'RECORDED_DATASET',
      provenance: datasetName,
    });
    results.push(res);
  }
  return results;
}

export async function approveVehicleIncident(incidentId, decision, actor = 'Manager') {
  const incident = await VehicleIncident.findOne({ incidentId });
  if (!incident) {
    const err = new Error(`Incident not found: ${incidentId}`);
    err.status = 404;
    throw err;
  }
  incident.approvalStatus = decision === 'APPROVE' ? 'APPROVED' : 'REJECTED';
  incident.approvedBy = actor;
  incident.approvedAt = new Date();
  await incident.save();
  return incident;
}

export async function getQnxFleetOverview() {
  const [vehicles, recentTelemetry, incidents] = await Promise.all([
    Vehicle.find({}).lean(),
    VehicleTelemetry.find({}).sort({ timestamp: -1 }).limit(100).lean(),
    VehicleIncident.find({}).sort({ timestamp: -1 }).limit(50).lean(),
  ]);

  const latestByVehicle = new Map();
  for (const t of recentTelemetry) {
    if (!latestByVehicle.has(t.vehicleId)) {
      latestByVehicle.set(t.vehicleId, t);
    }
  }

  let healthy = 0;
  let warning = 0;
  let critical = 0;
  const vehicleSummaries = vehicles.map((v) => {
    const latest = latestByVehicle.get(v.vehicleId) || null;
    const sev = latest?.severity || 'NORMAL';
    if (sev === 'CRITICAL') critical += 1;
    else if (sev === 'WARNING') warning += 1;
    else healthy += 1;
    return {
      ...v,
      healthStatus: sev,
      latestTelemetry: latest,
    };
  });

  return {
    totalVehicles: vehicles.length,
    healthyVehicles: healthy,
    warningVehicles: warning,
    criticalVehicles: critical,
    vehicles: vehicleSummaries,
    recentTelemetry: recentTelemetry.slice(0, 40),
    incidents,
  };
}
