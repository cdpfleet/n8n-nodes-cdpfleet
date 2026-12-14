import type {
	IDataObject,
	IHookFunctions,
	INodeType,
	INodeTypeDescription,
	IWebhookFunctions,
	IWebhookResponseData,
	JsonObject,
} from 'n8n-workflow';
import { NodeApiError, NodeConnectionTypes } from 'n8n-workflow';

const MONITORS_URL = 'https://cdpfleet.com/v1/monitors';

const isNotFound = (error: unknown) => {
	const e = error as { httpCode?: string; response?: { status?: number }; status?: number };
	return String(e.httpCode ?? e.response?.status ?? e.status) === '404';
};

export class CdpfleetTrigger implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'cdpfleet Trigger',
		name: 'cdpfleetTrigger',
		icon: { light: 'file:../../icons/cdpfleet.svg', dark: 'file:../../icons/cdpfleet.dark.svg' },
		group: ['trigger'],
		version: [1],
		subtitle: '={{$parameter["url"]}}',
		description: 'Starts the workflow when a web page changes',
		defaults: { name: 'cdpfleet Trigger' },
		inputs: [],
		outputs: [NodeConnectionTypes.Main],
		credentials: [{ name: 'cdpfleetApi', required: true }],
		webhooks: [
			{ name: 'default', httpMethod: 'POST', responseMode: 'onReceived', path: 'webhook' },
		],
		properties: [
			{
				displayName:
					'Needs a paid cdpfleet plan. The monitor is created when you activate the workflow and deleted when you deactivate it.',
				name: 'notice',
				type: 'notice',
				default: '',
			},
			{
				displayName: 'URL',
				name: 'url',
				type: 'string',
				default: '',
				required: true,
				placeholder: 'e.g. https://example.com/pricing',
				description: 'The public page to watch',
			},
			{
				displayName: 'Check Every',
				name: 'every',
				type: 'options',
				options: [
					{ name: '15 Minutes', value: '15m' },
					{ name: 'Day', value: '1d' },
					{ name: 'Hour', value: '1h' },
					{ name: 'Week', value: '1w' },
				],
				default: '1h',
				required: true,
				description: 'How often to load the page. Each check uses browser time on your plan.',
			},
			{
				displayName: 'Options',
				name: 'options',
				type: 'collection',
				placeholder: 'Add option',
				default: {},
				options: [
					{
						displayName: 'CSS Selector',
						name: 'selector',
						type: 'string',
						default: '',
						placeholder: 'e.g. .price',
						description: 'Compare only this part of the page',
					},
					{
						displayName: 'Country',
						name: 'country',
						type: 'string',
						default: '',
						placeholder: 'e.g. de',
						description: 'Two-letter code of the country to load the page from',
					},
				],
			},
		],
	};

	webhookMethods = {
		default: {
			async checkExists(this: IHookFunctions): Promise<boolean> {
				const data = this.getWorkflowStaticData('node');
				if (!data.monitorId) return false;
				try {
					const monitor = (await this.helpers.httpRequestWithAuthentication.call(
						this,
						'cdpfleetApi',
						{
							method: 'GET',
							url: `${MONITORS_URL}/${data.monitorId as string}`,
							json: true,
						},
					)) as { deliver?: { webhook?: { url?: string } } };
					return monitor.deliver?.webhook?.url === this.getNodeWebhookUrl('default');
				} catch (error) {
					if (!isNotFound(error)) throw new NodeApiError(this.getNode(), error as JsonObject);
					delete data.monitorId;
					return false;
				}
			},
			async create(this: IHookFunctions): Promise<boolean> {
				const options = this.getNodeParameter('options', {}) as IDataObject;
				const body: IDataObject = {
					url: this.getNodeParameter('url') as string,
					every: this.getNodeParameter('every') as string,
					deliver: { webhook: { url: this.getNodeWebhookUrl('default') } },
				};
				if (options.selector) body.selector = options.selector;
				if (options.country) body.country = options.country;
				try {
					const monitor = (await this.helpers.httpRequestWithAuthentication.call(
						this,
						'cdpfleetApi',
						{
							method: 'POST',
							url: MONITORS_URL,
							body,
							json: true,
						},
					)) as { monitor_id: string };
					this.getWorkflowStaticData('node').monitorId = monitor.monitor_id;
					return true;
				} catch (error) {
					throw new NodeApiError(this.getNode(), error as JsonObject);
				}
			},
			async delete(this: IHookFunctions): Promise<boolean> {
				const data = this.getWorkflowStaticData('node');
				if (!data.monitorId) return true;
				try {
					await this.helpers.httpRequestWithAuthentication.call(this, 'cdpfleetApi', {
						method: 'DELETE',
						url: `${MONITORS_URL}/${data.monitorId as string}`,
						json: true,
					});
				} catch (error) {
					if (!isNotFound(error)) return false;
				}
				delete data.monitorId;
				return true;
			},
		},
	};

	async webhook(this: IWebhookFunctions): Promise<IWebhookResponseData> {
		const body = this.getBodyData() as { type?: string; data?: IDataObject };
		const monitorId = this.getWorkflowStaticData('node').monitorId;
		// monitor.error deliveries, and anything that is not from this node's monitor, start nothing.
		if (body.type !== 'monitor.change' || !body.data || body.data.monitor_id !== monitorId)
			return {};
		return { workflowData: [this.helpers.returnJsonArray([body.data])] };
	}
}
