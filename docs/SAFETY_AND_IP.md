# Safety, Privacy, and Intellectual Property

## Curriculum accuracy and trust

- Preserve official textbook meaning and essential information.
- Maintain page-level provenance for textbook-derived content.
- Clearly label supplementary explanations, examples, and analogies.
- Do not present uncertain generated content as official curriculum requirements.
- Use automated validation plus human approval before publication.
- Provide a correction and rollback process.

## Student privacy and child protection

The platform may serve minors. Before launch:
- Define age-appropriate account and consent flows for target jurisdictions.
- Collect only data needed to deliver and improve learning.
- Establish retention and deletion policies for accounts, prompts, recordings, and analytics.
- Restrict access to student records by role and relationship.
- Do not expose student conversations or progress publicly by default.
- Avoid collecting voice/camera data in the MVP unless a clear need and appropriate safeguards exist.
- Provide reporting and moderation paths for unsafe content or interactions.
- Avoid manipulative streaks, pressure loops, or reward mechanics that exploit children.

This document is a product/engineering baseline, not legal advice. Obtain qualified legal and child-safety review before deployment.

## AI tutor behavior

- Answer within the active curriculum/lesson context when relevant.
- Cite approved lesson/source material.
- Distinguish official source content from supplementary explanation.
- Say when the source does not answer a question.
- Avoid fabricating quotations, page references, or curriculum rules.
- Use age-appropriate language and safety policies.
- Escalate sensitive or high-risk topics to safe, supportive responses and appropriate human oversight.

## Textbook and media rights

For each textbook, image, diagram, recording, and third-party asset, record owner, license/permission, permitted territories, permitted use, and expiry/attribution requirements where applicable. Uploading a file does not itself establish commercial reuse rights.

## Character intellectual property

The project prompt names Stewie Griffin from *Family Guy*. This is a third-party copyrighted character. Do not assume that a reference in the brief grants adaptation, distribution, trademark, voice, or commercial rights.

Before any public or commercial use, obtain appropriate legal review and licensing. The safe default is to design an original, independently recognizable teacher character with its own name, silhouette, proportions, clothing, voice, personality, and visual language. Avoid copying protected character elements or imitating a performer’s voice.

## Security baseline

- Role-based access and least privilege.
- Secure authentication and session handling.
- Encryption in transit and at rest.
- Signed, expiring media URLs.
- Upload validation and malware scanning.
- Rate limits and cost quotas.
- Secret management; no credentials in source control.
- Audit logs for content approval and administrative changes.
- Backups and tested recovery.
- Vulnerability and dependency updates.

## Incident readiness

Define owners and procedures for data exposure, unsafe tutor output, copyright complaints, corrupted curriculum content, and service outages. Maintain a documented process to suspend affected content, investigate, notify as legally required, and restore safe service.
