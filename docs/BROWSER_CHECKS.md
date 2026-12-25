# Browser checks
Only submit a public HTTP or HTTPS demo that you control. Do not use production accounts, real checkout, secret URLs or private information. The worker is stateless. It does not submit a contact form, follow external links or press purchase controls. Host required assets on the same origin and keep demonstration data in the browser.

Playwright captures 1440×900, 768×1024 and 390×844. Document width is compared with viewport width. The landing page checks semantic navigation and fragment targets, a hero heading, at least two feature cards, a footer and an initially invalid form with a required field and an email control.

## Optional deterministic selectors
Use data-pi attributes to identify the demonstration controls. If an interaction cannot be located the attempt goes to a reviewer. Design the demo to begin with an empty task list or empty cart.

| Demo | Attribute values |
| --- | --- |
| Landing | hero and feature are alternatives to semantic heading and article markup |
| Task manager | new, create, list, edit, edit-input, save, complete, active, all, delete |
| Store | products, product, search, category, details, detail, add, cart, total, increase, quantity |

The task runner creates a temporary local example, edits it, reloads the page to check persistence, marks it complete, tests the active filter, restores all items and removes its example. Mark a completed state with a checked checkbox, aria-checked or data-completed. The store runner tests an empty search, applies a category, opens details, adds one demo item and increments it. Put the numeric line total in data-value on the total element. This check assumes a simple cart with no delivery fee.

## Offline container test
Build the worker as described below, activate the project virtual environment and install the developer requirements. From the repository root run the following on PowerShell.

```powershell
$env:TEST_BROWSER_CONTAINER='1'
python -m pytest apps/ai-evaluator -q
Remove-Item Env:TEST_BROWSER_CONTAINER
```

The test supplies HTML directly through the broker without DNS or external network access. It checks the stage events, landing-page requirements and exact pixel dimensions for all three captures. The broker passes a project-local profile derived from [Microsoft Playwright v1.55.0](https://github.com/microsoft/playwright/blob/v1.55.0/utils/docker/seccomp_profile.json) under the [Apache 2.0 license](https://github.com/microsoft/playwright/blob/v1.55.0/LICENSE). The profile permits Chromium's chroot operation inside its user namespace while the outer container drops all capabilities. The host daemon must support these namespaces.

## Isolation
Build the browser image on a dedicated Linux runner.

```sh
docker build -t pocket-browser:1 -f apps/ai-evaluator/Browser.Dockerfile apps/ai-evaluator
```

The broker launches one read-only container per task with network disabled, Chromium sandbox enabled, unprivileged user, bounded CPU, memory, process count and temporary space. It sends only the demo URL and task strategy. A JSON pipe carries GET requests and captures. The broker resolves public IPs for each same-origin request, pins the connection to a validated IP, retains TLS hostname verification and checks redirect destinations. Cross-origin resources, port overrides, unsupported methods, service workers and downloads are restricted. The request budget is 100, the response budget is 16 MB and the browser deadline is 55 seconds.

Run a staging smoke test with Chromium sandbox support, user namespaces and a compatible seccomp profile on the worker host. If namespaces are unavailable use a different worker host. Keep the sandbox enabled. Block outbound private, management, metadata and non-HTTP destinations at the network layer as a second control. Never run student code on the API or give the browser Docker access. If the worker is unavailable, assessments require staff review.
