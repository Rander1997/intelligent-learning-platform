# Adaptive Practice Sequence Engine

## Purpose
Selects existing approved assessment items for one learner and one lesson. It is a selection and scheduling layer, not a question generator.

## Selection policy
1. Recovery items (incorrect, partially-correct, or support-assisted latest attempt) are prioritized first.
2. Due spaced-review items follow.
3. Unseen approved items are used to introduce practice when capacity remains.
4. Items with unresolved grading are withheld pending review.
5. Skill balancing prefers skills with fewer selected items within the same priority tier.
6. The sequence is deterministic, bounded to 1–12 items, and preserves each item's lesson block and citation keys.

## Spaced retrieval
After independent correct recall, the initial interval heuristic is 1, 3, 7, 14, then 30 days based on the consecutive unaided-success streak. Any later error or assisted answer resets the item to recovery. These intervals are transparent starter values, not a calibrated forgetting curve, validated FSRS schedule, or claim about an individual learner's memory.

## Safety and scope
- Only approved items in the exact selected lesson are eligible.
- Every selected item retains its source block and citation keys.
- Attempt history must belong to the requested learner; cross-learner data fails closed.
- The latest attempt per item is authoritative.
- No content, question, answer, explanation or external source is generated.
- Unresolved grading is excluded rather than treated as success.

## Competitive design synthesis
Khan Academy documents personalized Mastery Challenges that select skills using mastery level and time since review, with multiple questions per skill. Duolingo describes resurfacing mistakes and spaced practice. Brilliant emphasizes hands-on problems, immediate feedback and stepwise guidance. Rander adopts personalized retrieval, mistake recovery and skill balancing, while retaining a strict curriculum-page evidence chain and learner-scoped attempt records.

## Limits
This is a deterministic domain planner. Persistence, authenticated learner identity, server-side authorization, item-bank adapters, live student UI, and empirical calibration remain separate implementation requirements.
