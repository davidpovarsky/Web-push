# Web Push shortcut launcher

This repository contains a static PWA client. `index.html` registers `sw.js`,
requests notification permission through the existing buttons, and sends the
browser-generated subscription JSON to the configured subscription endpoint.
`manifest.json` supplies the relative PWA start URL, scope and icons.

The subscription service implementation, its authorization/storage rules and
the current deployed hosting configuration are outside this source snapshot.
The client endpoint and VAPID configuration are unchanged by this review.

## Notification and setup contracts

The service worker encodes `pushUrl` and `pushBody` into the page query when a
notification is clicked. `URLSearchParams` decodes that transport once. The page
preserves literal percent text and the encoded parameters inside a supplied
`shortcuts://` URL.

The existing body format is a semicolon-separated list such as
`SHORTCUT=Example;PARAM=https://example.test/?q=a=b`. The first equals sign
separates a field name from its complete value. Empty values and the existing
whitespace handling retain their previous behavior.

Setup is stored as complete only after a successful HTTP acknowledgement from
the subscription service. A rejected HTTP response leaves setup incomplete and
shows its status. A successful acknowledgement preserves the existing request,
success message and transition to the main screen. It does not prove that a
future notification was delivered to a physical device.

## Focused offline regression checks

Run without installing dependencies:

```sh
node --test tests/web-push.test.cjs
```

The tests evaluate the actual inline page script and service-worker source in
Node VM contexts. DOM, service-worker registration, notifications, navigation,
storage and HTTP boundaries are explicit synthetic fixtures; accidental live
network calls fail. The worker's notification-click URL feeds the real page
handler so encoding is checked across both source files.

On Node v24.22.3, the exact baseline `04420b7d9e999b54528359843d1a88652adcbc93`
produced 5 passes and 6 expected assertion failures among 11 checks. The scoped
repair passes all 11. Cases cover percent text, encoded shortcut query values,
equals-containing parameters, HTTP 401/503 rejection, successful HTTP 204,
network failure, missing registration and ordinary first launch.

The complete 11-file baseline was independently restored with matching file
bytes, executable modes, Git blob IDs and root tree before the repair. Its
history boundary is explicitly shallow. No live push, subscription-service
request, browser permission prompt, iOS/device acceptance or deployment was
performed by these checks. Product-owner and security acceptance remain
separate integration gates.
