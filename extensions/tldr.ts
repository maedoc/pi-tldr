/**
 * TLDR Mode — small-screen response compressor
 *
 * Toggles a prompt instruction that tells the LLM to keep prose
 * short and unformatted. Tool calls and code changes are unaffected.
 *
 * Toggle: /tldr or Ctrl+Q
 * Status: shows "TLDR" in footer when active
 * Persists across reload/resume
 */

import type { ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent";
import { Key } from "@earendil-works/pi-tui";

const TLDR_INSTRUCTIONS = `
TLDR OUTPUT MODE is ON. You are being viewed on a very small screen.
Follow these rules for ALL prose responses:
- Keep each paragraph under 30 words, max 2-3 paragraphs total for explanations
- No markdown headers (##), no horizontal rules
- No bullet lists (use inline commas instead: "did X, Y, Z")
- No code fences unless showing actual code the user asked for
- No filler transitions ("Great question!", "Let me help", etc.)
- Be direct: state what you did or found, then stop
- Tool calls and code changes are UNAFFECTED - do full-quality work, just compress the prose
`;

export default function (pi: ExtensionAPI) {
	let tldrMode = false;

	function updateStatus(ctx: ExtensionContext): void {
		if (tldrMode) {
			ctx.ui.setStatus("tldr", ctx.ui.theme.fg("warning", "TLDR"));
		} else {
			ctx.ui.setStatus("tldr", undefined);
		}
	}

	function toggle(ctx: ExtensionContext): void {
		const turningOn = !tldrMode;
		tldrMode = !tldrMode;
		updateStatus(ctx);
		ctx.ui.notify(tldrMode ? "TLDR mode ON" : "TLDR mode OFF", "info");

		// When turning ON while idle, auto-request a compact restyle of the last reply
		if (turningOn && ctx.isIdle()) {
			pi.sendUserMessage(
				"Rewrite your last response in TLDR format: short paragraphs, no headers/bullets/fences, just the key points."
			);
		}
	}

	pi.registerCommand("tldr", {
		description: "Toggle TLDR mode (small-screen compact responses)",
		handler: async (_args, ctx) => {
			toggle(ctx);
		},
	});

	pi.registerShortcut(Key.ctrl("q"), {
		description: "Toggle TLDR mode",
		handler: async (ctx) => {
			toggle(ctx);
		},
	});

	pi.on("before_agent_start", async (event) => {
		if (tldrMode) {
			return {
				systemPrompt: event.systemPrompt + "\n\n" + TLDR_INSTRUCTIONS,
			};
		}
	});

	pi.on("session_start", async (_event, ctx) => {
		// Restore state from session entries
		const last = ctx.sessionManager.getEntries()
			.filter((e) => e.type === "custom" && e.customType === "tldr-state")
			.pop() as { data?: { active: boolean } } | undefined;
		if (last?.data) {
			tldrMode = last.data.active;
		}
		updateStatus(ctx);
	});

	pi.on("turn_start", async () => {
		// Persist current state so it survives reload/resume
		pi.appendEntry("tldr-state", { active: tldrMode });
	});

	pi.on("session_shutdown", async (_event, ctx) => {
		ctx.ui.setStatus("tldr", undefined);
	});
}
