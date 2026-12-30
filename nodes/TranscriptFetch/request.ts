import type { IDataObject, IExecuteFunctions } from 'n8n-workflow';
import { NodeApiError } from 'n8n-workflow';

import { CLIENT_HEADERS } from './client';

export const BASE_URL = 'https://transcriptfetch.com';

/** One authenticated call of the action node; HTTP errors are raised as node errors. */
export async function request(
	this: IExecuteFunctions,
	method: 'GET' | 'POST' | 'DELETE',
	url: string,
	body?: IDataObject,
	qs?: IDataObject,
): Promise<IDataObject> {
	try {
		return (await this.helpers.httpRequestWithAuthentication.call(this, 'transcriptFetchApi', {
			method,
			baseURL: BASE_URL,
			url,
			body,
			qs,
			json: true,
			headers: { Accept: 'application/json', ...CLIENT_HEADERS },
		})) as IDataObject;
	} catch (error) {
		throw new NodeApiError(this.getNode(), error as never);
	}
}
