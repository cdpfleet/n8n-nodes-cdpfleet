import type {
	IDataObject,
	IExecuteFunctions,
	IHttpRequestOptions,
	INodeExecutionData,
	INodeType,
	INodeTypeDescription,
	JsonObject,
} from 'n8n-workflow';
import { NodeApiError, NodeConnectionTypes, NodeOperationError, sleep } from 'n8n-workflow';

const BASE_URL = 'https://cdpfleet.com';
const CHECK_DEADLINE_MS = 5 * 60 * 1000;

// The API answers errors as {error, message}. A file request gets that JSON as bytes.
function apiMessage(error: unknown): { message?: string } {
	const { response } = error as { response?: { data?: unknown } };
	let data = response?.data;
	if (data instanceof ArrayBuffer || ArrayBuffer.isView(data)) {
		try {
			data = JSON.parse(Buffer.from(data as Uint8Array).toString('utf8'));
		} catch {
			return {};
		}
	}
	const { message, error: code } = (data ?? {}) as { message?: string; error?: string };
	const text = message ?? code;
	return text ? { message: text } : {};
}

async function request(
	ctx: IExecuteFunctions,
	itemIndex: number,
	options: Omit<IHttpRequestOptions, 'url'> & { path: string },
) {
	const { path, ...rest } = options;
	try {
		return await ctx.helpers.httpRequestWithAuthentication.call(ctx, 'cdpfleetApi', {
			json: true,
			timeout: 120000,
			...rest,
			url: `${BASE_URL}${path}`,
		});
	} catch (error) {
		throw new NodeApiError(ctx.getNode(), error as JsonObject, { itemIndex, ...apiMessage(error) });
	}
}

export class Cdpfleet implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'cdpfleet',
		name: 'cdpfleet',
		icon: { light: 'file:../../icons/cdpfleet.svg', dark: 'file:../../icons/cdpfleet.dark.svg' },
		group: ['transform'],
		version: [1],
		subtitle: '={{$parameter["operation"]}}',
		description: 'Read, screenshot and check web pages in real browsers',
		defaults: { name: 'cdpfleet' },
		inputs: [NodeConnectionTypes.Main],
		outputs: [NodeConnectionTypes.Main],
		usableAsTool: true,
		credentials: [{ name: 'cdpfleetApi', required: true }],
		properties: [
			{
				displayName: 'Resource',
				name: 'resource',
				type: 'options',
				noDataExpression: true,
				options: [
					{ name: 'Page', value: 'page' },
					{ name: 'Site', value: 'site' },
				],
				default: 'page',
			},
			{
				displayName: 'Operation',
				name: 'operation',
				type: 'options',
				noDataExpression: true,
				displayOptions: { show: { resource: ['page'] } },
				options: [
					{
						name: 'Check',
						value: 'check',
						action: 'Check a page',
						description: 'Find broken links, errors, SEO issues or missing security headers',
					},
					{
						name: 'Compare Countries',
						value: 'compare',
						action: 'Compare a page across countries',
						description: 'Load the same page from 2 to 5 countries and show what differs',
					},
					{
						name: 'Read',
						value: 'read',
						action: 'Read a page',
						description: 'Get a page as Markdown, text, links or HTML',
					},
					{
						name: 'Save as PDF',
						value: 'pdf',
						action: 'Save a page as PDF',
						description: 'Save a page as a PDF file',
					},
					{
						name: 'Take Screenshot',
						value: 'screenshot',
						action: 'Take a screenshot of a page',
						description: 'Capture the visible part of a page or all of it',
					},
				],
				default: 'read',
			},
			{
				displayName: 'Operation',
				name: 'operation',
				type: 'options',
				noDataExpression: true,
				displayOptions: { show: { resource: ['site'] } },
				options: [
					{
						name: 'List URLs',
						value: 'listUrls',
						action: 'List the urls of a site',
						description: "Get a site's URLs from its sitemaps and the links on the start page",
					},
				],
				default: 'listUrls',
			},
			{
				displayName: 'URL',
				name: 'url',
				type: 'string',
				default: '',
				required: true,
				placeholder: 'e.g. https://example.com',
				description: 'A public http or https address. Use sites you own or are allowed to access.',
			},
			{
				displayName: 'Formats',
				name: 'formats',
				type: 'multiOptions',
				displayOptions: { show: { operation: ['read'] } },
				options: [
					{ name: 'HTML', value: 'html' },
					{ name: 'Links', value: 'links' },
					{ name: 'Markdown', value: 'markdown' },
					{ name: 'Text', value: 'text' },
				],
				default: ['markdown'],
				required: true,
				description: 'What to return',
			},
			{
				displayName: 'Image Format',
				name: 'imageFormat',
				type: 'options',
				displayOptions: { show: { operation: ['screenshot'] } },
				options: [
					{ name: 'JPEG', value: 'jpeg' },
					{ name: 'PNG', value: 'png' },
				],
				default: 'png',
				required: true,
			},
			{
				displayName: 'Full Page',
				name: 'fullPage',
				type: 'boolean',
				displayOptions: { show: { operation: ['screenshot'] } },
				default: false,
				required: true,
				description: 'Whether to capture the whole page instead of the visible part',
			},
			{
				displayName: 'Page Size',
				name: 'pageSize',
				type: 'options',
				displayOptions: { show: { operation: ['pdf'] } },
				options: [
					{ name: 'A4', value: 'A4' },
					{ name: 'Letter', value: 'Letter' },
				],
				default: 'A4',
				required: true,
			},
			{
				displayName: 'Put Output File in Field',
				name: 'binaryPropertyName',
				type: 'string',
				displayOptions: { show: { operation: ['screenshot', 'pdf'] } },
				default: 'data',
				required: true,
				hint: 'The name of the output binary field to put the file in',
			},
			{
				displayName: 'Countries',
				name: 'countries',
				type: 'string',
				displayOptions: { show: { operation: ['compare'] } },
				default: 'us,de',
				required: true,
				placeholder: 'e.g. us,de,jp',
				description:
					'2 to 5 two-letter country codes, separated by commas. The others are compared with the first.',
			},
			{
				displayName: 'Check',
				name: 'check',
				type: 'options',
				displayOptions: { show: { operation: ['check'] } },
				options: [
					{
						name: 'Broken Links',
						value: 'broken-links',
						description: 'Which links on the page fail or redirect',
					},
					{
						name: 'Page Health',
						value: 'page-health',
						description: 'JavaScript errors, failed requests and Web Vitals',
					},
					{
						name: 'Security Headers',
						value: 'security-headers',
						description: 'Headers graded A to F, redirects and the certificate',
					},
					{
						name: 'SEO',
						value: 'seo',
						description: 'Title, description, canonical, robots and hreflang',
					},
				],
				default: 'page-health',
				required: true,
			},
			{
				displayName: 'Limit',
				name: 'limit',
				type: 'number',
				typeOptions: { minValue: 1, maxValue: 5000 },
				displayOptions: { show: { operation: ['listUrls'] } },
				default: 50,
				description: 'Max number of results to return',
			},
			{
				displayName: 'Options',
				name: 'options',
				type: 'collection',
				placeholder: 'Add option',
				displayOptions: { show: { operation: ['read', 'screenshot', 'pdf'] } },
				default: {},
				options: [
					{
						displayName: 'Country',
						name: 'country',
						type: 'string',
						default: '',
						placeholder: 'e.g. de',
						description: 'Two-letter code of the country to load the page from',
					},
					{
						displayName: 'Max Wait (Seconds)',
						name: 'max_wait',
						type: 'number',
						typeOptions: { minValue: 1, maxValue: 60 },
						default: 20,
						description: 'How long to wait for the page to load',
					},
				],
			},
		],
	};

	async execute(this: IExecuteFunctions): Promise<INodeExecutionData[][]> {
		const items = this.getInputData();
		const out: INodeExecutionData[] = [];

		for (let i = 0; i < items.length; i++) {
			try {
				const operation = this.getNodeParameter('operation', i) as string;
				const url = this.getNodeParameter('url', i) as string;
				const options = this.getNodeParameter('options', i, {}) as IDataObject;
				const body: IDataObject = { url };
				if (options.country) body.country = options.country;
				if (options.max_wait) body.max_wait = options.max_wait;

				if (operation === 'screenshot' || operation === 'pdf') {
					const isPdf = operation === 'pdf';
					const format = this.getNodeParameter(isPdf ? 'pageSize' : 'imageFormat', i) as string;
					body.format = format;
					if (!isPdf) body.full_page = this.getNodeParameter('fullPage', i) as boolean;
					const file = (await request(this, i, {
						method: 'POST',
						path: `/v1/functions/${operation}`,
						body,
						encoding: 'arraybuffer',
					})) as ArrayBuffer;
					const ext = isPdf ? 'pdf' : format === 'jpeg' ? 'jpg' : 'png';
					const field = this.getNodeParameter('binaryPropertyName', i) as string;
					const binary = await this.helpers.prepareBinaryData(
						Buffer.from(file),
						`${isPdf ? 'page' : 'screenshot'}.${ext}`,
						isPdf ? 'application/pdf' : `image/${format}`,
					);
					out.push({ json: { url }, binary: { [field]: binary }, pairedItem: { item: i } });
					continue;
				}

				if (operation === 'listUrls') {
					body.max_urls = this.getNodeParameter('limit', i) as number;
					const res = await request(this, i, { method: 'POST', path: '/v1/functions/map', body });
					for (const u of res.urls as string[])
						out.push({ json: { url: u }, pairedItem: { item: i } });
					continue;
				}

				let json: IDataObject;
				if (operation === 'read') {
					body.formats = this.getNodeParameter('formats', i) as string[];
					json = await request(this, i, { method: 'POST', path: '/v1/functions/scrape', body });
				} else if (operation === 'compare') {
					body.countries = (this.getNodeParameter('countries', i) as string)
						.split(',')
						.map((c) => c.trim().toLowerCase())
						.filter(Boolean);
					body.formats = ['markdown'];
					json = await request(this, i, { method: 'POST', path: '/v1/functions/geo', body });
				} else if (operation === 'check') {
					const check = this.getNodeParameter('check', i) as string;
					json = await request(this, i, {
						method: 'POST',
						path: `/v1/tools/${check}`,
						body: { ...body, wait: 50 },
					});
					const deadline = Date.now() + CHECK_DEADLINE_MS;
					while (json.status === 'running' && Date.now() < deadline) {
						await sleep(1000);
						json = await request(this, i, {
							method: 'GET',
							path: `/v1/tools/runs/${json.run_id as string}?wait=50`,
						});
					}
					if (json.status === 'running') {
						throw new NodeOperationError(
							this.getNode(),
							'The check is still running after 5 minutes',
							{
								itemIndex: i,
								description: `Read it later in your cdpfleet dashboard. Run ID: ${json.run_id as string}`,
							},
						);
					}
				} else {
					throw new NodeOperationError(this.getNode(), `Unknown operation: ${operation}`, {
						itemIndex: i,
					});
				}
				out.push({ json, pairedItem: { item: i } });
			} catch (error) {
				if (this.continueOnFail()) {
					out.push({ json: { error: (error as Error).message }, pairedItem: { item: i } });
					continue;
				}
				// Both constructors return an error that already has their type unchanged.
				if (error instanceof NodeApiError)
					throw new NodeApiError(this.getNode(), error as unknown as JsonObject);
				throw new NodeOperationError(this.getNode(), error as Error, { itemIndex: i });
			}
		}
		return [out];
	}
}
