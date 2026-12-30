// A fake of what n8n hands a node: its parameters (with the defaults from the
// node's own description) and the authenticated request helper.
const { TranscriptFetch } = require('../dist/nodes/TranscriptFetch/TranscriptFetch.node.js');
const { TranscriptFetchTrigger } = require('../dist/nodes/TranscriptFetch/TranscriptFetchTrigger.node.js');

function parameterReader(description, values) {
	return (name) => {
		if (name in values) return values[name];
		const current = { resource: 'transcript', ...values };
		const shown = (p) =>
			Object.entries(p.displayOptions?.show ?? {}).every(([key, allowed]) => allowed.includes(current[key]));
		const property = description.properties.find((p) => p.name === name && shown(p));
		if (!property) throw new Error(`The node has no parameter ${name} here`);
		return property.default;
	};
}

/** `reply(request, n)` answers the n-th request; throwing fails it. */
function fakeHelpers(reply) {
	const sent = [];
	return {
		sent,
		helpers: {
			async httpRequestWithAuthentication(credential, options) {
				sent.push(options);
				return reply(options, sent.length - 1);
			},
		},
	};
}

/** Run the action node once, for one input item. */
async function run(values, reply = () => ({ ok: true, data: {} }), { continueOnFail = false } = {}) {
	const node = new TranscriptFetch();
	const read = parameterReader(node.description, values);
	const { sent, helpers } = fakeHelpers(reply);
	const context = {
		helpers,
		getInputData: () => [{ json: {} }],
		getNodeParameter: (name) => read(name),
		getNode: () => ({ name: 'TranscriptFetch', type: 'transcriptFetch', typeVersion: 2, position: [0, 0], parameters: {} }),
		continueOnFail: () => continueOnFail,
	};
	const [items] = await node.execute.call(context);
	return { sent, json: items[0].json };
}

/** A context for the trigger's webhook methods. */
function trigger(values, reply, staticData = {}) {
	const node = new TranscriptFetchTrigger();
	const read = parameterReader(node.description, values);
	const { sent, helpers } = fakeHelpers(reply);
	const context = {
		helpers,
		getNodeParameter: (name) => read(name),
		getWorkflowStaticData: () => staticData,
		getNodeWebhookUrl: () => 'https://n8n.example.com/webhook/abc',
		getWorkflow: () => ({ name: 'My workflow' }),
		getNode: () => ({ name: 'Trigger', type: 'transcriptFetchTrigger', typeVersion: 2, position: [0, 0], parameters: {} }),
	};
	const call = (method) => node.webhookMethods.default[method].call(context);
	return { sent, call };
}

module.exports = { run, trigger };
