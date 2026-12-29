# Learner Remediation Runtime

The learner remediation runtime connects curriculum-owned skill-gap diagnosis to
the adaptive remediation planner in one deterministic orchestration boundary.

## Flow

1. Verify that the learner intelligence, learner ID, graph and content scope
   agree.
2. Analyze only explicitly selected target skills against the approved,
   acyclic prerequisite graph.
3. Build a remediation plan from approved source assets and approved
   independent checks in the same subject, curriculum, textbook edition and
   content scope.
4. Rebuild the plan and compare the complete result before treating it as safe.

## Safety behavior

- Unknown target skills and invalid graphs do not produce a remediation plan.
- The planner validates recommendation reasons, actions, roles, graph membership
  and exact skill titles before dereferencing any path entry.
- Graph, recommendation, asset and independent-check registries have bounded
  input sizes.
- Missing approved assets or checks produce an explicitly partial plan rather
  than invented substitute material.
- Teacher-review requirements block automated remediation.
- The runtime never creates explanations, examples, diagrams, exercises,
  questions or answer keys.

## Trust boundary

This is a pure domain orchestration layer. A trusted server must authenticate
the learner, authorize access to the exact curriculum edition and approved
registries, and provide current records. It does not persist progress or expose
answer keys to a student client. Official curriculum and learner-upload scopes
remain separate.

See also [Skill Gap Diagnosis](SKILL_GAP_DIAGNOSIS_ENGINE.md) and
[Adaptive Remediation Plan Engine](ADAPTIVE_REMEDIATION_PLAN_ENGINE.md).
