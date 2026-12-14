# n8n-nodes-cdpfleet

An [n8n](https://n8n.io) community node for [cdpfleet](https://cdpfleet.com). It opens web pages in real browsers: read them, save screenshots and PDFs, check them for problems, and start a workflow when a page changes.

[Installation](#installation) · [Credentials](#credentials) · [Operations](#operations) · [Compatibility](#compatibility) · [Resources](#resources)

## Installation

Follow the [community nodes installation guide](https://docs.n8n.io/integrations/community-nodes/installation/) and enter `n8n-nodes-cdpfleet`.

## Credentials

1. Create an account at [cdpfleet.com](https://cdpfleet.com/app).
2. In the dashboard, open **API keys** and copy a key.
3. In n8n, create a **Cdpfleet API** credential and paste the key. n8n tests it when you save.

## Operations

**Cdpfleet** node:

- **Read a page**: the page's content as Markdown, text or HTML, with its links
- **Take a screenshot**: of the visible part or the whole page
- **Save a page as PDF**
- **Compare countries**: load the same page from several countries and see what differs
- **Check a page**: page health, broken links, SEO or security headers
- **List site URLs**: from the site's sitemaps and links

**Cdpfleet Trigger** node:

- **Page changed**: starts the workflow when a page's content changes. Activating the workflow creates a page monitor in your cdpfleet account, and deactivating it deletes the monitor. Page monitors need a paid cdpfleet plan.

Use it on sites you own or are allowed to access.

## Compatibility

Tested with n8n 2.50.9.

## Resources

- [cdpfleet Functions documentation](https://cdpfleet.com/docs/functions)
- [n8n community nodes documentation](https://docs.n8n.io/integrations/#community-nodes)

## License

[MIT](LICENSE.md)
