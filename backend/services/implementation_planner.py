import json
import logging
import math
import os
from typing import Any
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen

from backend.schemas.project_schema import ProjectInput

logger = logging.getLogger(__name__)


def _safe_text(value: Any, fallback: str = "") -> str:
    if value is None:
        return fallback
    text = str(value).strip()
    return text if text else fallback


def _safe_positive_int(value: Any, fallback: int = 1) -> int:
    try:
        parsed = int(float(value))
    except (TypeError, ValueError):
        return fallback
    return parsed if parsed > 0 else fallback


def _to_string_list(value: Any) -> list[str]:
    if isinstance(value, list):
        return [str(item).strip() for item in value if _safe_text(item)]
    if _safe_text(value):
        return [str(value).strip()]
    return []


def _split_weeks(total_weeks: int, ratios: list[float]) -> list[int]:
    slots = [max(1, int(round(total_weeks * ratio))) for ratio in ratios]
    diff = total_weeks - sum(slots)
    index = 0
    while diff != 0:
        pointer = index % len(slots)
        if diff > 0:
            slots[pointer] += 1
            diff -= 1
        elif slots[pointer] > 1:
            slots[pointer] -= 1
            diff += 1
        index += 1
    return slots


def _phase_templates(model: str) -> list[dict[str, Any]]:
    base = [
        {
            "phase_name": "Project Discovery and Charter",
            "owners": ["Project Manager", "Product Owner"],
            "objectives": [
                "Lock scope and success KPIs",
                "Confirm assumptions and dependencies",
                "Publish initial roadmap and risk log",
            ],
            "work_items": [
                "Run discovery workshops",
                "Write scope baseline and acceptance criteria",
                "Set communication and reporting cadence",
            ],
            "deliverables": ["Project charter", "Scope baseline", "Risk register v1"],
            "quality_gates": ["Stakeholder signoff", "Scope signoff", "Risk review signoff"],
            "exit_criteria": ["Scope approved", "KPIs approved", "Roadmap approved"],
        },
        {
            "phase_name": "Architecture and Technical Design",
            "owners": ["Tech Lead", "Solution Architect"],
            "objectives": [
                "Finalize architecture and module boundaries",
                "Define integration contracts and NFR targets",
                "Establish security and compliance controls",
            ],
            "work_items": [
                "Create HLD and LLD",
                "Design API contracts and data flows",
                "Run architecture review board",
            ],
            "deliverables": ["Architecture pack", "Contract definitions", "Design signoff"],
            "quality_gates": ["Architecture review passed", "Security review passed", "NFR baseline approved"],
            "exit_criteria": ["Design baseline frozen", "Critical decisions documented", "Dev-ready specs available"],
        },
        {
            "phase_name": "Environment and Delivery Setup",
            "owners": ["DevOps Engineer", "QA Lead"],
            "objectives": [
                "Prepare environments and CI/CD",
                "Enable automated quality checks",
                "Set monitoring and rollback controls",
            ],
            "work_items": [
                "Configure CI pipeline and checks",
                "Provision lower environments",
                "Create deployment and rollback runbooks",
            ],
            "deliverables": ["CI/CD baseline", "Environment readiness checklist", "Ops runbook"],
            "quality_gates": ["Pipeline dry-run passed", "Env parity validated", "Rollback rehearsal passed"],
            "exit_criteria": ["Staging deploy works", "Quality checks automated", "Observability active"],
        },
        {
            "phase_name": "Core Module Development",
            "owners": ["Engineering Lead", "Backend Lead", "Frontend Lead"],
            "objectives": [
                "Deliver priority features with quality controls",
                "Maintain sprint or milestone predictability",
                "Keep defect leakage under control",
            ],
            "work_items": [
                "Implement planned stories/modules",
                "Run code reviews and static checks",
                "Maintain unit and service test coverage",
            ],
            "deliverables": ["Core features", "Test evidence", "Sprint/milestone reports"],
            "quality_gates": ["Code quality threshold met", "Unit test target met", "No blocker defects"],
            "exit_criteria": ["Core backlog delivered", "Critical defects closed", "Release candidate prepared"],
        },
        {
            "phase_name": "Integration and End-to-End Validation",
            "owners": ["Integration Lead", "QA Lead"],
            "objectives": [
                "Stabilize cross-system workflows",
                "Validate integration contracts and reliability",
                "Complete regression and performance validation",
            ],
            "work_items": [
                "Run integration and E2E suites",
                "Execute load and resilience tests",
                "Fix high-priority defects",
            ],
            "deliverables": ["Integration report", "E2E report", "Performance report"],
            "quality_gates": ["Integration pass-rate target met", "Regression stable", "Performance SLOs met"],
            "exit_criteria": ["Integration stable", "UAT candidate approved", "Release blockers zero"],
        },
        {
            "phase_name": "UAT and Release Readiness",
            "owners": ["Product Owner", "QA Lead", "Project Manager"],
            "objectives": [
                "Complete UAT with business stakeholders",
                "Finalize training and handover",
                "Approve go-live readiness",
            ],
            "work_items": [
                "Run UAT scripts and collect signoff",
                "Close release-critical defects",
                "Run go-live readiness review",
            ],
            "deliverables": ["UAT signoff", "Training pack", "Go-live checklist"],
            "quality_gates": ["UAT signed off", "Readiness checklist approved", "Support model confirmed"],
            "exit_criteria": ["Business acceptance complete", "Runbook ready", "Deployment approval granted"],
        },
        {
            "phase_name": "Production Go-Live and Hypercare",
            "owners": ["Release Manager", "DevOps Engineer", "Support Lead"],
            "objectives": [
                "Deploy safely to production",
                "Monitor and stabilize early-life operations",
                "Close project with knowledge transfer",
            ],
            "work_items": [
                "Execute controlled rollout",
                "Run daily hypercare triage",
                "Publish post-implementation review",
            ],
            "deliverables": ["Release report", "Hypercare tracker", "Closure summary"],
            "quality_gates": ["Deployment validated", "No unresolved Sev-1 incidents", "KPI trend stable"],
            "exit_criteria": ["Hypercare closed", "Ops handover complete", "Project closure approved"],
        },
    ]

    model_extra = {
        "Agile": ["Define DoR/DoD and sprint plan", "Run retrospectives", "Use sprint demos for validation", "Backlog reprioritization by feedback", "Feature flags for safer rollout", "Story-level UAT mapping", "Fold prod feedback into backlog"],
        "DevOps": ["Track DORA metrics", "Trunk-based flow", "Automated security checks", "Frequent integration cycles", "Resilience drills", "Canary/blue-green rehearsal", "MTTR tracking during hypercare"],
        "Waterfall": ["Change control freeze", "Formal design gates", "Phase gate reporting", "Spec-driven development", "Formal SIT cycles", "Department signoff UAT", "Closure document pack"],
        "V-Model": ["Requirements-to-tests mapping", "Parallel test-design", "Verification checklist", "Traceability matrix updates", "Evidence capture per requirement", "Compliance-oriented UAT", "Archive validation artifacts"],
        "Spiral": ["Risk-driven loop planning", "Architecture spikes", "Loop-end risk reviews", "Iterative replanning", "Risk burn-down checkpoint", "Risk board before release", "Lessons captured for next cycle"],
    }
    extra = model_extra.get(model, ["Confirm assumptions", "Validate architecture choices", "Automate quality", "Track delivery and risk", "Stage integration rollout", "Run readiness checklist", "Capture lessons learned"])

    for index, phase in enumerate(base):
        phase["work_items"].append(extra[index])
    return base


def _build_context(project: ProjectInput, recommended_model: str) -> dict[str, Any]:
    duration_months = _safe_positive_int(project.project_duration_months, 6)
    duration_weeks = max(8, duration_months * 4)
    team_size = _safe_positive_int(project.team_size, 6)
    integrations = max(0, int(project.number_of_integrations))
    return {
        "project_name": _safe_text(project.project_name, "Untitled Project"),
        "project_description": _safe_text(project.project_description, "No description provided."),
        "project_budget": float(project.project_budget),
        "project_duration_months": duration_months,
        "project_duration_weeks": duration_weeks,
        "team_size": team_size,
        "number_of_integrations": integrations,
        "recommended_model": _safe_text(recommended_model, "Hybrid"),
        "integration_intensity": "high" if integrations >= 10 else "moderate" if integrations >= 4 else "low",
    }


def _extract_json_from_text(raw_text: str) -> dict[str, Any]:
    text = raw_text.strip()
    if text.startswith("```"):
        start = text.find("{")
        end = text.rfind("}")
        if start != -1 and end != -1 and end > start:
            text = text[start:end + 1]
    return json.loads(text)


def _normalize_phase(item: dict[str, Any], index: int, start_default: int) -> dict[str, Any]:
    phase_number = _safe_positive_int(item.get("phase_number"), index + 1)
    phase_name = _safe_text(item.get("phase_name") or item.get("name"), "")
    raw_phase = _safe_text(item.get("phase"), "")
    if not phase_name:
        phase_name = raw_phase.split(":", 1)[1].strip() if ":" in raw_phase else (raw_phase or f"Stage {phase_number}")

    duration_weeks = _safe_positive_int(item.get("duration_weeks"), 1)
    start_week = _safe_positive_int(item.get("start_week"), start_default)
    end_week = _safe_positive_int(item.get("end_week"), start_week + duration_weeks - 1)
    if end_week < start_week:
        end_week = start_week + duration_weeks - 1
    duration_weeks = end_week - start_week + 1

    return {
        "phase_number": phase_number,
        "phase_name": phase_name,
        "phase": f"Phase {phase_number}: {phase_name}",
        "start_week": start_week,
        "end_week": end_week,
        "duration_weeks": duration_weeks,
        "objectives": _to_string_list(item.get("objectives")),
        "work_items": _to_string_list(item.get("work_items") or item.get("tasks")),
        "deliverables": _to_string_list(item.get("deliverables")),
        "quality_gates": _to_string_list(item.get("quality_gates")),
        "exit_criteria": _to_string_list(item.get("exit_criteria")),
        "owners": _to_string_list(item.get("owners")),
        "dependencies": _to_string_list(item.get("dependencies")),
        "integration_focus": _to_string_list(item.get("integration_focus")),
    }


def _normalize_plan_payload(payload: dict[str, Any], context: dict[str, Any], source: str) -> dict[str, Any]:
    phases = []
    running_week = 1
    incoming = payload.get("phases")
    if isinstance(incoming, list):
        for index, item in enumerate(incoming):
            if not isinstance(item, dict):
                continue
            phase = _normalize_phase(item, index, running_week)
            phases.append(phase)
            running_week = phase["end_week"] + 1

    team_allocation = payload.get("team_allocation", {})
    if not isinstance(team_allocation, dict):
        team_allocation = {}
    integration_strategy = payload.get("integration_strategy", {})
    if not isinstance(integration_strategy, dict):
        integration_strategy = {}
    governance = payload.get("governance", {})
    if not isinstance(governance, dict):
        governance = {}
    communication_plan = payload.get("communication_plan", {})
    if not isinstance(communication_plan, dict):
        communication_plan = {}

    return {
        "project_name": context["project_name"],
        "recommended_model": context["recommended_model"],
        "planning_source": source,
        "summary": _safe_text(payload.get("summary"), f"{context['project_name']} delivery plan generated."),
        "plan_scope": _safe_text(payload.get("plan_scope"), "Full implementation lifecycle"),
        "execution_mode": _safe_text(payload.get("execution_mode"), context["recommended_model"]),
        "phases": phases,
        "milestones": _to_string_list(payload.get("milestones")),
        "team_allocation": team_allocation,
        "integration_strategy": {
            "approach": _safe_text(integration_strategy.get("approach"), ""),
            "sequence": _to_string_list(integration_strategy.get("sequence")),
            "test_gates": _to_string_list(integration_strategy.get("test_gates")),
        },
        "governance": {
            "cadence": _safe_text(governance.get("cadence"), ""),
            "decision_forum": _safe_text(governance.get("decision_forum"), ""),
            "tracking_metrics": _to_string_list(governance.get("tracking_metrics")),
        },
        "communication_plan": {
            "status_channel": _safe_text(communication_plan.get("status_channel"), ""),
            "steering_cadence": _safe_text(communication_plan.get("steering_cadence"), ""),
            "reporting_format": _safe_text(communication_plan.get("reporting_format"), ""),
        },
        "risk_controls": _to_string_list(payload.get("risk_controls")),
        "assumptions": _to_string_list(payload.get("assumptions")),
    }


def _call_external_ai_planner(context: dict[str, Any]) -> dict[str, Any]:
    api_url = os.getenv("IMPLEMENTATION_PLAN_API_URL", "https://api.openai.com/v1/chat/completions")
    api_key = os.getenv("IMPLEMENTATION_PLAN_API_KEY")
    model_name = os.getenv("IMPLEMENTATION_PLAN_MODEL", "gpt-4o-mini")
    timeout_seconds = float(os.getenv("IMPLEMENTATION_PLAN_TIMEOUT_SEC", "45"))
    if not api_key:
        raise RuntimeError("IMPLEMENTATION_PLAN_API_KEY is not set")

    user_prompt = (
        "Create a complete implementation plan with exactly 7 named phases.\n"
        "Phase naming format: 'Phase N: <name>' for each phase.\n"
        "Each phase must include objectives, work_items, deliverables, quality_gates, exit_criteria, owners.\n"
        "Return JSON only.\n\n"
        f"project_name: {context['project_name']}\n"
        f"description: {context['project_description']}\n"
        f"recommended_model: {context['recommended_model']}\n"
        f"duration_months: {context['project_duration_months']}\n"
        f"team_size: {context['team_size']}\n"
        f"integrations: {context['number_of_integrations']}\n"
        f"integration_intensity: {context['integration_intensity']}\n"
    )

    payload = {
        "model": model_name,
        "temperature": 0.2,
        "messages": [
            {"role": "system", "content": "You are a principal delivery architect. Return JSON only."},
            {"role": "user", "content": user_prompt},
        ],
    }

    request = Request(
        api_url,
        data=json.dumps(payload).encode("utf-8"),
        headers={"Content-Type": "application/json", "Authorization": f"Bearer {api_key}"},
        method="POST",
    )

    try:
        with urlopen(request, timeout=timeout_seconds) as response:
            raw = json.loads(response.read().decode("utf-8"))
    except (HTTPError, URLError, TimeoutError) as error:
        raise RuntimeError(f"AI planner API request failed: {error}") from error

    choices = raw.get("choices", [])
    if not choices:
        raise ValueError("AI planner response missing choices")
    content = choices[0].get("message", {}).get("content", "")
    if isinstance(content, list):
        content = "".join(chunk.get("text", "") if isinstance(chunk, dict) else str(chunk) for chunk in content)
    if not _safe_text(content):
        raise ValueError("AI planner returned empty content")

    normalized = _normalize_plan_payload(_extract_json_from_text(content), context, source="ai")
    if not normalized["phases"]:
        raise ValueError("AI planner returned no phases")
    return normalized


def _build_fallback_plan(context: dict[str, Any]) -> dict[str, Any]:
    weeks = max(8, context["project_duration_weeks"])
    templates = _phase_templates(context["recommended_model"])
    slots = _split_weeks(weeks, [0.1, 0.14, 0.12, 0.28, 0.16, 0.1, 0.1])
    team_size = context["team_size"]
    team = {
        "engineering": max(2, int(round(team_size * 0.55))),
        "qa": max(1, int(math.ceil(team_size * 0.2))),
        "devops": max(1, int(math.ceil(team_size * 0.15))),
    }
    team["product"] = max(1, team_size - team["engineering"] - team["qa"] - team["devops"])

    phase_items = []
    start_week = 1
    for index, tmpl in enumerate(templates):
        duration = slots[index]
        end_week = start_week + duration - 1
        number = index + 1
        dependencies = [f"Outputs from Phase {number - 1}"] if number > 1 else []
        integration_focus = ["No external integrations in this phase"] if context["number_of_integrations"] == 0 else [
            f"Coordinate contracts for {context['number_of_integrations']} integrations",
            "Validate contract and error-handling behavior",
            "Run staged end-to-end checks",
        ]

        phase_items.append({
            "phase_number": number,
            "phase_name": tmpl["phase_name"],
            "phase": f"Phase {number}: {tmpl['phase_name']}",
            "start_week": start_week,
            "end_week": end_week,
            "duration_weeks": duration,
            "objectives": tmpl["objectives"],
            "work_items": tmpl["work_items"],
            "deliverables": tmpl["deliverables"],
            "quality_gates": tmpl["quality_gates"],
            "exit_criteria": tmpl["exit_criteria"],
            "owners": tmpl["owners"],
            "dependencies": dependencies,
            "integration_focus": integration_focus,
        })
        start_week = end_week + 1

    return {
        "project_name": context["project_name"],
        "recommended_model": context["recommended_model"],
        "planning_source": "heuristic_fallback",
        "summary": (
            f"{context['project_name']} is planned in 7 detailed phases over "
            f"{context['project_duration_months']} months using {context['recommended_model']} execution."
        ),
        "plan_scope": "End-to-end implementation from discovery to hypercare",
        "execution_mode": context["recommended_model"],
        "phases": phase_items,
        "milestones": [
            "Phase 1 signoff: charter baseline",
            "Phase 2 signoff: architecture baseline",
            "Phase 3 signoff: delivery setup ready",
            "Phase 4 signoff: core build complete",
            "Phase 5 signoff: integration stable",
            "Phase 6 signoff: UAT and release approval",
            "Phase 7 signoff: hypercare closure",
        ],
        "team_allocation": {**team, "notes": "Re-balance each phase based on critical path."},
        "integration_strategy": {
            "approach": "Contract-first staged integration",
            "sequence": ["Inventory interfaces", "Validate contracts", "Run full end-to-end flow checks"],
            "test_gates": ["Contract gate", "Integration gate", "Pre-prod gate"],
        },
        "governance": {
            "cadence": "Daily standup, weekly review, bi-weekly steering",
            "decision_forum": "PM + Product + Tech Lead + QA Lead",
            "tracking_metrics": ["Milestone burn-down", "Defect trend", "Integration pass-rate", "Release readiness"],
        },
        "communication_plan": {
            "status_channel": "Weekly dashboard and risk register",
            "steering_cadence": "Bi-weekly",
            "reporting_format": "RAG status + blockers + mitigation",
        },
        "risk_controls": [
            "Track top risks with owners and due dates",
            "Gate releases on quality and readiness checks",
            "Keep rollback-ready deployment package",
            "Run hypercare triage until KPIs stabilize",
        ],
        "assumptions": [
            "Stakeholders are available for timely decisions",
            "Integration partners provide stable test access",
            "Planned team capacity is maintained",
            "Scope changes follow governance workflow",
        ],
    }


def generate_implementation_plan(project: ProjectInput, recommended_model: str) -> dict[str, Any]:
    context = _build_context(project, recommended_model)
    try:
        return _call_external_ai_planner(context)
    except Exception as error:
        logger.warning("AI implementation planner unavailable, using fallback plan: %s", error)
        return _build_fallback_plan(context)
