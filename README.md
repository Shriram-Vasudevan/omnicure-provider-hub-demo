# Omnicure Provider Hub

Public conference workspace with fictional physicians, credentials, hospitals, and schedules. No login or production services. Files and edits stay in each visitor's browser.

## Workspace

Switch between Hospital, Physician, and Company. Alex Morgan starts **In progress**, with three approved credentials, two missing uploads, and an unsigned hospital acknowledgment. Three proposed shifts remain pending clearance until Company and Hospital finish the reviews; Company can then confirm the assignments.

Ten physicians and 56 day/night shifts cover two hospitals over two weeks. Week and agenda views support hospital selection and the next week. Reset workspace restores this scenario. Saved dates advance with the current day.

## Develop

Serve `dist/` with a static HTTP server. `npm run check` checks syntax; `npm test` verifies reviews, onboarding, proposed shifts, scheduling, and saved dates. All runtime dependencies and assets are included in `dist/`.

## Hosting

GitHub Pages publishes `dist/` through `.github/workflows/pages.yml` on pushes to `main`. The app uses relative asset paths and hash routes, so it supports a project subdirectory or a custom domain without a build step. This deployment has no ChatGPT hosting dependency.

Only synthetic demo assets are included. The production Omnicure application is separate.
