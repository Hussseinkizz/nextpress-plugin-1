type PluginContext = {
	plugin: { id: string; slug: string; version: string };
	site: { id: string };
	use: (request: { settings?: boolean; asset?: string }) => Promise<Record<string, unknown>>;
	resources: {
		posts: {
			get: (args: { id: string }) => Promise<Record<string, unknown> | null>;
		};
	};
	storage: {
		get: (key: string) => Promise<unknown>;
		set: (key: string, value: unknown) => Promise<void>;
	};
	events: {
		emit: (eventName: string, payload?: Record<string, unknown>) => Promise<void>;
	};
	log: {
		info: (message: string, data?: Record<string, unknown>) => void;
		warn: (message: string, data?: Record<string, unknown>) => void;
		error: (message: string, data?: Record<string, unknown>) => void;
	};
};

function escapeHtml(input: string): string {
	return input
		.replace(/&/g, "&amp;")
		.replace(/</g, "&lt;")
		.replace(/>/g, "&gt;")
		.replace(/"/g, "&quot;")
		.replace(/'/g, "&#39;");
}

/**
 * Post Callout Banner plugin (v1.0.0).
 * Demonstrates isolated WASM execution, declarative settings, asset loading,
 * scoped post reads, plugin storage, and custom events.
 */
export default function createPlugin(nextpress: PluginContext) {
	if (!nextpress) {
		throw new Error("Nextpress context not found");
	}

	return {
		async onActivate() {
			nextpress.log.info("Post Callout Banner v1.1.0 activated");
		},

		async onDeactivate() {
			nextpress.log.info("Post Callout Banner deactivated");
		},

		actions: {
			"post.published": async (event: Record<string, unknown>) => {
				const postId =
					typeof event.postId === "string"
						? event.postId
						: typeof event.id === "string"
							? event.id
							: "";
				if (!postId) return;

				const settings = await nextpress.use({ settings: true });
				const maxChars = typeof settings.maxPreviewChars === "number" ? settings.maxPreviewChars : 120;
				const post = await nextpress.resources.posts.get({ id: postId });
				const title = post && typeof post.title === "string" ? post.title : "Untitled";
				const rawExcerpt = post && typeof post.excerpt === "string" ? post.excerpt : "";

				const record = {
					postId,
					title,
					excerptPreview: rawExcerpt.slice(0, maxChars),
					version: "1.1.0",
					recordedAt: Date.now(),
				};
				await nextpress.storage.set(`post:${postId}`, record);
				await nextpress.storage.set("last-published", record);
				await nextpress.events.emit("banner.recorded", { postId, version: "1.1.0" });
			},
		},

		filters: {
			"content.render": async (html: string, meta?: Record<string, unknown>) => {
				const settings = await nextpress.use({ settings: true });
				const isPost = Boolean(meta && meta.isPost === true);
				const showOnPages = settings.showOnPages === true;
				if (!isPost && !showOnPages) {
					return html;
				}

				const heading =
					typeof settings.heading === "string" && settings.heading.trim()
						? settings.heading.trim()
						: "Editor's Note";
				const tone =
					typeof settings.tone === "string" && settings.tone.trim()
						? settings.tone.trim()
						: "info";

				const asset = await nextpress.use({ asset: "banner.txt" });
				const template = typeof asset.text === "string" ? asset.text : "";
				const bannerHtml = template
					.replace(/\{\{heading\}\}/g, escapeHtml(heading))
					.replace(/\{\{tone\}\}/g, escapeHtml(tone))
					.replace(/\{\{version\}\}/g, "1.1.0");

				if (html.includes("<main")) {
					return html.replace("<main", `${bannerHtml}\n<main`);
				}
				return `${bannerHtml}\n${html}`;
			},
		},
	};
}
