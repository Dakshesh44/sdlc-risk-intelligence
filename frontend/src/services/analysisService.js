const API_BASE_URL = import.meta.env.VITE_API_URL || "http://127.0.0.1:8000";
const API_ANALYZE_PATH = import.meta.env.VITE_API_ANALYZE_PATH || "/predict";
const API_PLAN_PATH = import.meta.env.VITE_API_PLAN_PATH || "/implementation-plan";
const API_PAYLOAD_STYLE = (import.meta.env.VITE_API_PAYLOAD_STYLE || "snake").toLowerCase();

const toNumber = (value, fallback = 0) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
};

const clampPercentage = (value) => Math.max(0, Math.min(100, Math.round(toNumber(value))));

const toSnakePayload = (data) => ({
  project_name: data.projectName,
  project_description: data.projectDescription,
  project_budget: toNumber(data.projectBudget),
  project_duration_months: toNumber(data.projectDurationMonths),
  team_size: toNumber(data.teamSize),
  number_of_integrations: toNumber(data.numberOfIntegrations),
  team_experience_level: toNumber(data.teamExperienceLevel),
  agile_maturity_level: toNumber(data.agileMaturityLevel),
  requirement_clarity: toNumber(data.requirementClarity),
  client_involvement_level: toNumber(data.clientInvolvementLevel),
  regulatory_strictness: toNumber(data.regulatoryStrictness),
  system_complexity: toNumber(data.systemComplexity),
  automation_level: toNumber(data.automationLevel),
  delivery_urgency: toNumber(data.deliveryUrgency),
  requirement_change_frequency: toNumber(data.requirementChangeFrequency),
  decision_making_speed: toNumber(data.decisionMakingSpeed),
  domain_criticality: toNumber(data.domainCriticality),
  risk_tolerance_level: toNumber(data.riskToleranceLevel)
});

const createRequestPayload = (data) => {
  if (API_PAYLOAD_STYLE === "camel") {
    return data;
  }

  if (API_PAYLOAD_STYLE === "both") {
    return {
      ...data,
      ...toSnakePayload(data),
    };
  }

  return toSnakePayload(data);
};

const extractExplainability = (raw) => {
  const source =
    raw.explainability ||
    raw.explanations ||
    raw.reasons ||
    raw.insights ||
    raw.top_contributing_factors ||
    [];

  if (Array.isArray(source)) {
    return source.map((item, index) => {
      if (typeof item === "string") {
        return {
          title: `Factor ${index + 1}`,
          text: `Top contributing factor: ${item.replace(/_/g, " ")}`,
        };
      }
      return {
        title: item.title || item.label || item.feature || `Insight ${index + 1}`,
        text:
          item.text ||
          item.reason ||
          item.description ||
          (item.feature
            ? `Impact: ${toNumber(item.impact).toFixed(4)}`
            : ""),
      };
    });
  }

  if (source && typeof source === "object") {
    return Object.entries(source).map(([title, text]) => ({
      title,
      text: String(text ?? ""),
    }));
  }

  return [];
};

const extractModelScores = (raw, selectedModel, confidence) => {
  const alternatives =
    raw.model_scores ||
    raw.modelScores ||
    raw.alternatives ||
    raw.candidates ||
    raw.risks ||
    [];

  if (Array.isArray(alternatives) && alternatives.length) {
    return alternatives.map((item) => ({
      name: item.name || item.model || item.label || "Unknown Model",
      suitability: clampPercentage(
        item.suitability ??
        item.score ??
        (toNumber(item.probability) <= 1 ? toNumber(item.probability) * 100 : item.probability) ??
        0
      ),
    }));
  }

  if (alternatives && typeof alternatives === "object") {
    const isBaseline = String(raw.model_version || "").toLowerCase().includes("baseline");
    return Object.entries(alternatives).map(([name, value]) => ({
      name,
      suitability: isBaseline
        ? clampPercentage(100 - (toNumber(value) <= 1 ? toNumber(value) * 100 : value))
        : clampPercentage(toNumber(value) <= 1 ? toNumber(value) * 100 : value),
    }));
  }

  return [{ name: selectedModel, suitability: confidence }];
};

const normalizeResponse = (raw) => {
  const model =
    raw.model ||
    raw.recommended ||
    raw.recommended_model ||
    raw.recommendedModel ||
    raw.predicted_model ||
    raw.predictedModel ||
    raw.sdlc_model ||
    raw.sdlcModel;

  const baseConfidence =
    raw.confidence ??
    raw.confidence_score ??
    raw.confidenceScore ??
    raw.score ??
    raw.probability ??
    raw.prediction_probability;

  const confidence = clampPercentage(toNumber(baseConfidence) <= 1 ? toNumber(baseConfidence) * 100 : baseConfidence);

  if (!model) {
    throw new Error("Backend response missing model field (expected recommended/model/recommended_model/predicted_model).");
  }

  return {
    model,
    confidence: confidence || 0,
    explainability: extractExplainability(raw),
    modelScores: extractModelScores(raw, model, confidence || 0),
    projectId: raw.project_id || raw.projectId || null,
    modelVersion: raw.model_version || raw.modelVersion || null,
    inferenceTime: raw.inference_time ?? raw.inferenceTime ?? null,
    explainabilitySource: raw.explainability_source || raw.explainabilitySource || null,
    generatedAt: raw.generated_at || raw.generatedAt || new Date().toISOString(),
  };
};

const normalizeImplementationPlan = (raw) => {
  const toTextList = (value) => {
    if (Array.isArray(value)) {
      return value.map((item) => String(item));
    }
    if (value === null || value === undefined || value === "") {
      return [];
    }
    return [String(value)];
  };

  const phases = Array.isArray(raw.phases)
    ? raw.phases.map((phase, index) => ({
      phaseNumber: toNumber(phase.phase_number ?? phase.phaseNumber, index + 1),
      phaseName: phase.phase_name || phase.phaseName || phase.name || phase.phase || `Phase ${index + 1}`,
      phase: phase.phase || `Phase ${toNumber(phase.phase_number ?? phase.phaseNumber, index + 1)}: ${phase.phase_name || phase.phaseName || phase.name || "Execution Stage"}`,
      startWeek: toNumber(phase.start_week ?? phase.startWeek, 1),
      endWeek: toNumber(phase.end_week ?? phase.endWeek, 1),
      durationWeeks: toNumber(phase.duration_weeks ?? phase.durationWeeks, 1),
      objectives: toTextList(phase.objectives),
      workItems: toTextList(phase.work_items ?? phase.workItems ?? phase.tasks),
      deliverables: toTextList(phase.deliverables),
      qualityGates: toTextList(phase.quality_gates ?? phase.qualityGates),
      exitCriteria: toTextList(phase.exit_criteria ?? phase.exitCriteria),
      owners: toTextList(phase.owners),
      dependencies: toTextList(phase.dependencies),
      integrationFocus: toTextList(phase.integration_focus ?? phase.integrationFocus),
    }))
    : [];

  const milestones = Array.isArray(raw.milestones) ? raw.milestones.map((item) => String(item)) : [];
  const riskControls = Array.isArray(raw.risk_controls || raw.riskControls)
    ? (raw.risk_controls || raw.riskControls).map((item) => String(item))
    : [];

  return {
    projectName: raw.project_name || raw.projectName || "",
    recommendedModel: raw.recommended_model || raw.recommendedModel || "",
    planningSource: raw.planning_source || raw.planningSource || "unknown",
    summary: raw.summary || "",
    planScope: raw.plan_scope || raw.planScope || "",
    executionMode: raw.execution_mode || raw.executionMode || "",
    phases,
    milestones,
    teamAllocation: raw.team_allocation || raw.teamAllocation || {},
    integrationStrategy: raw.integration_strategy || raw.integrationStrategy || {},
    governance: raw.governance || {},
    communicationPlan: raw.communication_plan || raw.communicationPlan || {},
    riskControls,
    assumptions: Array.isArray(raw.assumptions) ? raw.assumptions.map((item) => String(item)) : [],
  };
};

const parseErrorMessage = async (response) => {
  try {
    const data = await response.json();
    return data?.message || data?.error || data?.detail || `Request failed with status ${response.status}`;
  } catch (_error) {
    return `Request failed with status ${response.status}`;
  }
};

export const AnalysisService = {
  async analyzeProject(data) {
    if (!API_BASE_URL) {
      throw new Error("Analysis failed: Backend is not configured. (VITE_API_URL missing)");
    }

    const headers = { "Content-Type": "application/json" };

    try {
      const response = await fetch(`${API_BASE_URL}${API_ANALYZE_PATH}`, {
        method: "POST",
        headers,
        body: JSON.stringify(createRequestPayload(data)),
      });

      if (!response.ok) {
        throw new Error(await parseErrorMessage(response));
      }

      const raw = await response.json();
      return normalizeResponse(raw);
    } catch (error) {
      if (error.message.includes('Failed to fetch')) {
        throw new Error(`Connection Error: Unable to reach the backend at ${API_BASE_URL}. Ensure the service is running.`);
      }
      throw error;
    }
  },
  async getModelStatus() {
    const response = await fetch(`${API_BASE_URL}/model-status`);
    if (!response.ok) {
      throw new Error(await parseErrorMessage(response));
    }
    return response.json();
  },
  async generateImplementationPlan(data, recommendedModel) {
    if (!API_BASE_URL) {
      throw new Error("Implementation planning failed: Backend is not configured. (VITE_API_URL missing)");
    }

    const payload = {
      ...createRequestPayload(data),
      recommended_model: recommendedModel,
    };

    const response = await fetch(`${API_BASE_URL}${API_PLAN_PATH}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });

    if (!response.ok) {
      throw new Error(await parseErrorMessage(response));
    }

    const raw = await response.json();
    return normalizeImplementationPlan(raw);
  },
  async submitFeedback(data) {
    const response = await fetch(`${API_BASE_URL}/feedback`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    });
    if (!response.ok) {
      throw new Error(await parseErrorMessage(response));
    }
    return response.json();
  },
};
