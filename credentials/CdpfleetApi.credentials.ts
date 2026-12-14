import type {
	IAuthenticateGeneric,
	Icon,
	ICredentialTestRequest,
	ICredentialType,
	INodeProperties,
} from 'n8n-workflow';

export class CdpfleetApi implements ICredentialType {
	name = 'cdpfleetApi';

	displayName = 'Cdpfleet API';

	icon: Icon = { light: 'file:../icons/cdpfleet.svg', dark: 'file:../icons/cdpfleet.dark.svg' };

	documentationUrl =
		'https://github.com/cdpfleet/n8n-nodes-cdpfleet?tab=readme-ov-file#credentials';

	properties: INodeProperties[] = [
		{
			displayName: 'API Key',
			name: 'apiKey',
			type: 'string',
			typeOptions: { password: true },
			default: '',
			required: true,
			description: 'Copy it from the cdpfleet dashboard, under API keys',
		},
	];

	authenticate: IAuthenticateGeneric = {
		type: 'generic',
		properties: { headers: { 'x-api-key': '={{$credentials.apiKey}}' } },
	};

	test: ICredentialTestRequest = {
		request: { baseURL: 'https://cdpfleet.com', url: '/v1/me', method: 'GET' },
	};
}
