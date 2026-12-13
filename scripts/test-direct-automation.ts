import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { matchesAutomationKeyword, splitAutomationKeywords } from "../src/lib/automation/trigger";
import { directAutomationHasChanges, responseFingerprint, responseSequenceFingerprint } from "../components/dashboard/automation-response-compare";
import { resolveStoredReply, resolveAfterForm } from "../src/lib/automation/quick-reply-flow";
import type { MessageDraft, QuickReplyDraft } from "../components/dashboard/automation-form-utils";

assert.deepEqual(splitAutomationKeywords(" قیمت، موجودی; ۱ "), ["قیمت", "موجودی", "1"]);
assert.equal(matchesAutomationKeyword("قیمت,موجودی", "قیمت"), true);
assert.equal(matchesAutomationKeyword("قیمت,موجودی", "  موجودی "), true);
assert.equal(matchesAutomationKeyword("قیمت,موجودی", "سلام"), false);
assert.equal(matchesAutomationKeyword("قیمت,موجودی", "قیمت لطفا"), false, "Exact matching is required");
assert.equal(matchesAutomationKeyword("قیمت", "قیمت", "EXACT"), true);
assert.equal(matchesAutomationKeyword(null, "قیمت", "EXACT"), false, "Internal menu DM rules must not match text");
assert.equal(matchesAutomationKeyword("۱", "1"), true);

const finder=readFileSync("src/lib/automation/find-matching-automation.ts","utf8");
const webhook=readFileSync("app/api/webhooks/instagram/route.ts","utf8");
const api=readFileSync("app/api/direct-automation/route.ts","utf8");
const titleBoundedRoutes=[
  "app/api/direct-automation/route.ts",
  "app/api/automations/route.ts",
  "app/api/automations/[id]/route.ts",
  "app/api/automations/[id]/story-edit/route.ts",
  "app/api/automations/[id]/comment-edit/route.ts",
];
for(const route of titleBoundedRoutes){
  const code=readFileSync(route,"utf8");
  assert.ok(!code.includes("نام پاسخ حداکثر ۸۰ نویسه است."),
    "An internal generated automation title must not reject saving: "+route);
  assert.ok(/\.slice\(0,\s*80\)/.test(code),
    "Automation internal titles must be bounded on the server: "+route);
}

// Both manual DM menu and ice-breaker editors intentionally allow no
// response name. JSON null/omission must not be mistaken for an invalid title.
for (const route of [
  "app/api/automations/route.ts",
  "app/api/automations/[id]/route.ts",
]) {
  const source=readFileSync(route,"utf8");
  assert.ok(source.includes('title !== undefined && title !== null && typeof title !== "string"'),
    "Null internal response names must be accepted by generic API: "+route);
  assert.ok(source.includes('typeof title === "string" ? title.trim().slice(0, 80) || null : null'),
    "Optional response names must normalize to null, not be required: "+route);
}
const entryPointBuilder=readFileSync("components/dashboard/EntryPointFlowBuilder.tsx","utf8");
assert.ok(!entryPointBuilder.includes("title: responseName.trim() || null,"),
  "Entry-point creation must omit the internal title when left blank");
assert.ok(entryPointBuilder.includes('...(responseName.trim() ? { title: responseName.trim().slice(0, 80) } : {})'),
  "Entry-point editors must send a bounded title only when provided");

const sidebar=readFileSync("components/dashboard/DashboardSidebar.tsx","utf8");
const directList = readFileSync("components/dashboard/DirectAutomationList.tsx","utf8");
const directSkeleton = readFileSync("components/dashboard/DirectAutomationSkeleton.tsx","utf8");
const directEditor = readFileSync("components/dashboard/DirectAutomationEditor.tsx","utf8");
const directSuccess = readFileSync("components/dashboard/DirectAutomationSuccess.tsx","utf8");
const storyList = readFileSync("components/dashboard/StoryAutomationLanding.tsx","utf8");
const sharedList = readFileSync("components/dashboard/AutoRepliesManager.tsx","utf8");
const dashboard=readFileSync("components/dashboard/DashboardOverview.tsx","utf8");
assert.ok(finder.includes("matchesAutomationKeyword("), "DM resolver must match keywords");
assert.ok(finder.includes("Boolean(automation.keyword?.trim())"), "Internal menu/Icebreaker rules must be excluded");
assert.ok(!finder.includes("return automations[0] ?? null"),"No unconditional first-DM fallback");
assert.ok(webhook.includes('keyword: messageText || ""'), "Webhooks must send actual incoming text");
assert.ok(webhook.includes("findAutomationByQuickReplyPayload"),"Preserve existing Quick Reply routing");
assert.ok(webhook.includes("processLiveReplyContinuation"),"Preserve live continuation");
assert.ok(api.includes("SELECT id FROM"),"Keyword validation must serialize per account");
assert.ok(api.includes("splitAutomationKeywords"),"Detect duplicate normalized words across rules");
assert.ok(api.includes("invalidateAutomationCache"),"Update resolver cache after writes");
assert.ok(api.includes("parseReplies"),"Form trees must be persisted");
assert.ok(sidebar.includes('href: "/dashboard/direct-automation"'),"DM menu must be present");
assert.ok(!sidebar.includes('href: "/dashboard/comments"'),"Legacy unanswered comment menu must be removed");
assert.ok(dashboard.includes('title: "پاسخ خودکار دایرکت"') && dashboard.includes('href: "/dashboard/direct-automation"'),"Real dashboard home card must link to new DM replies");
assert.ok(!dashboard.includes('کامنت‌های بی‌پاسخ') && !dashboard.includes('href: "/dashboard/comments"'),"Real dashboard home must not link to deleted unanswered comments");

assert.ok(directSkeleton.includes("<AutoRepliesSkeleton includeCreateButton />"),"DM list loading must use the story/comment skeleton including create button");
assert.ok(directList.includes('min-h-[84px]') && directList.includes('rounded-[22px]') && directList.includes('space-y-2.5'),"DM list must mirror story/comment row layout");
assert.ok(sharedList.includes('min-h-[84px]') && sharedList.includes('rounded-[22px]'),"Story/comment row reference changed");
assert.ok(directList.includes('className="daira-leading-action flex min-h-[54px] w-full flex-row items-center'),"DM create button must use shared RTL leading icon layout");
assert.ok(storyList.includes('className="daira-leading-action flex min-h-[54px] w-full flex-row items-center'),"Story create button must share the RTL leading icon layout");
assert.ok(directList.indexOf('<Plus size={20} aria-hidden="true" />') < directList.indexOf('<span>ایجاد پاسخ جدید</span>'),"DM plus icon must lead label");
assert.ok(storyList.includes("<Plus size={20} />") && storyList.indexOf("<Plus size={20} />") < storyList.indexOf("<span>ایجاد پاسخ جدید</span>"),"Story reference button expected");
assert.ok(!directEditor.includes("ArrowRight") && !directEditor.includes("> بازگشت</button>"),"Do not duplicate header back button");
assert.ok(directEditor.includes('if(completed)return <DirectAutomationSuccess'),"Show success screen after server confirmation");
assert.ok(!directEditor.includes('router.push("/dashboard/direct-automation",{scroll:true})'),"Saving must not immediately redirect past success");
assert.ok(directSuccess.includes('sd-success-ring') && directSuccess.includes('sd-success-path'),"Success checkmark animation is required");
assert.ok(directSuccess.includes("بازگشت به لیست پاسخ‌ها"),"Success screen must have list button");


// Editing an existing direct reply must not allow saving without a real change.
assert.ok(directEditor.includes("const hasChanges=!original||directAutomationHasChanges("),
  "DM edit must compute dirty state from saved keywords and response");
assert.ok(directEditor.includes("setOriginalResponseSignature(existing?responseSequenceFingerprint(initialMessages):null)"),
  "DM edit must take the saved response as its baseline after hydration");
assert.ok(directEditor.includes("disabled={saving||!keywordValid||!hasChanges}"),
  "DM edit Save must be disabled when there are no changes");
assert.ok(directEditor.includes("onDraftChange={getShowcaseDraftHandler(item.id)}"),
  "Unsaved showcase slide edits must also enable Save");
assert.ok(directEditor.includes("(original&&!hasChanges)"),
  "A submit triggered without changes must not send the API update");

const sampleMessage: MessageDraft = {
  id: "old-record-id", messageType: "TEXT", text: "سلام",
  mediaUrl: "", mediaId: "", showcaseId: "", formId: "", quickReplies: [],
};
const signature = responseFingerprint(sampleMessage);
const unchanged = (params: Partial<Parameters<typeof directAutomationHasChanges>[0]> = {}) =>
  directAutomationHasChanges({
    originalKeywords: ["قیمت", "موجودی"],
    currentKeywords: ["موجودی", "قیمت"],
    originalResponseSignature: signature,
    currentMessage: { ...sampleMessage, id: "new-client-generated-id" },
    ...params,
  });
assert.equal(unchanged(), false, "Opening an existing DM automation must keep Save disabled");
assert.equal(unchanged({ currentKeywords: ["قیمت", "موجودی", "قیمت"] }), false,
  "Keyword reordering and duplicates do not change the rule");
assert.equal(unchanged({ currentKeywords: ["قیمت", "موجودی", "ارسال"] }), true,
  "Adding a keyword should enable Save");
assert.equal(unchanged({ currentKeywords: ["قیمت"] }), true,
  "Removing a keyword should enable Save");
assert.equal(unchanged({ currentMessage: { ...sampleMessage, text: "سلام!" } }), true,
  "Editing reply text should enable Save");
assert.equal(unchanged({ currentMessage: { ...sampleMessage, text: "سلام" } }), false,
  "Undoing a text edit should disable Save again");
assert.equal(unchanged({ showcaseDraftChanged: true }), true,
  "Modifying a saved showcase draft should enable Save");
assert.equal(unchanged({ originalResponseSignature: null }), false,
  "Save must remain disabled until the saved response has finished loading");
assert.equal(responseFingerprint({ ...sampleMessage, id: "different-id" }), signature,
  "Generated message IDs must not count as content edits");
const formReply: QuickReplyDraft = {
  id: "first", title: "بله", payload: "server-payload", nextMessageId: null,
  destinationType: "FORM", destinationText: "", destinationFormId: "",
  destinationShowcaseId: "", destinationMediaUrl: "", destinationMediaId: "",
  destinationQuestion: "چه رنگی؟", destinationQuickReplies: [{
    id: "nested", title: "آبی", payload: "nested-payload", nextMessageId: null,
    destinationType: "TEXT", destinationText: "آبی موجود است",
    destinationFormId: "", destinationShowcaseId: "", destinationMediaUrl: "",
    destinationMediaId: "", destinationQuestion: "", destinationQuickReplies: [],
  }],
};
const formMessage: MessageDraft = { ...sampleMessage, messageType: "FORM", text: "سؤال", quickReplies: [formReply] };
const formSignature = responseFingerprint(formMessage);
assert.equal(unchanged({
  originalResponseSignature: formSignature,
  currentMessage: { ...formMessage, id: "other-id", quickReplies: [
    { ...formReply, id: "other-reply", payload: "other-payload", destinationQuickReplies: [
      { ...formReply.destinationQuickReplies[0], id: "other-child", payload: "other-nested-payload" },
    ] },
  ] },
}), false, "Regenerated form IDs/payloads must not enable Save");
assert.equal(unchanged({
  originalResponseSignature: formSignature,
  currentMessage: { ...formMessage, quickReplies: [
    { ...formReply, destinationQuickReplies: [
      { ...formReply.destinationQuickReplies[0], destinationText: "آبی تمام شد" },
    ] },
  ] },
}), true, "Editing a nested form destination must enable Save");

// Ordered multi-message replies reuse the existing automation execution loop.
const automationEngine = readFileSync("src/lib/automation/execute-automation.ts","utf8");
assert.ok(automationEngine.includes("resolveNextSequentialMessage(automation.messages, currentMessage.id)"),
  "Engine must send successive messages in database order");
assert.ok(api.includes("const rawMessages: unknown[] = Array.isArray(body.messages)"),
  "API must accept multi-message sequences without breaking legacy clients");
assert.ok(api.includes("const MAX_DM_MESSAGES = 5"),
  "API must enforce a bounded outbound sequence");
assert.ok(api.includes("order:index") && api.includes("retainedMessageIds"),
  "API must save order and preserve previously stored message IDs");
assert.ok(!api.includes("existing.slice(1)"),
  "Editing a direct automation must not silently erase all later messages");
assert.ok(directEditor.includes('messages:prepared'),
  "The editor must save every composed message, not just the first");
assert.ok(directEditor.includes("moveMessage(index,-1)") &&
  directEditor.includes("moveMessage(index,1)"), "Message order must be editable");
assert.ok(directEditor.includes("editor.prepareExternalSave()"),
  "Every message editor must validate and finalize its draft before saving");

const imageMessage: MessageDraft = {
  ...sampleMessage, id: "image_1", messageType: "IMAGE",
  text: "", mediaUrl: "https://cdn.example.com/image.jpg",
};
const orderedSequence=[sampleMessage,imageMessage];
const sequenceSignature=responseSequenceFingerprint(orderedSequence);
assert.equal(responseSequenceFingerprint([
  {...sampleMessage,id:"some-other-db-id"},
  {...imageMessage,id:"new-id"},
]),sequenceSignature,"Generated message IDs do not count as sequence changes");
assert.notEqual(responseSequenceFingerprint([imageMessage,sampleMessage]),sequenceSignature,
  "Reordering messages must enable Save");
assert.notEqual(responseSequenceFingerprint([sampleMessage]),sequenceSignature,
  "Removing messages must enable Save");
assert.equal(directAutomationHasChanges({
  originalKeywords:["قیمت"],currentKeywords:["قیمت"],
  originalResponseSignature:sequenceSignature,currentMessage:sampleMessage,
  currentMessages:[{...sampleMessage,id:"replaced"},{...imageMessage,id:"other"}],
}),false,"Hydrated, unchanged multi-message rule must stay clean");
assert.equal(directAutomationHasChanges({
  originalKeywords:["قیمت"],currentKeywords:["قیمت"],
  originalResponseSignature:sequenceSignature,currentMessage:sampleMessage,
  currentMessages:[imageMessage,sampleMessage],
}),true,"Changing message order must be a meaningful edit");

console.log("DIRECT_AUTOMATION_INTEGRATION_OK",{
  exactKeywords:true,internalDmIsolation:true,quickReplyPreservation:true,
  liveContinuationPreservation:true,duplicateKeywordGuard:true,
  multiTypeEditor:true,sidebar:true,
});

assert.ok(!directEditor.includes("فرم باید آخرین پیام باشد"), "Interactive forms may appear before other messages");
assert.ok(!api.includes("فرم باید آخرین پیام باشد"), "API must accept interactive form sequences");
assert.ok(api.includes("seenReplyPayloads"), "Quick reply payloads must be unique across the entire DM sequence");
assert.ok(automationEngine.includes("resolveAfterForm(automation.messages, ownerMessage.id"), "Resume after the selected form, not the first message");
assert.ok(automationEngine.includes("currentMessage.quickReplies.length > 0"), "Do not send later messages before a choice");
const chain = [
  { id: "intro", quickReplies: [] },
  { id: "form1", quickReplies: [{ id: "root1", payload: "p1", replyText: JSON.stringify({
    destinationType: "FORM", destinationQuickReplies: [{ payload: "leaf1", destinationType: "TEXT" }],
  }) }] },
  { id: "image", quickReplies: [] },
  { id: "form2", quickReplies: [{ id: "root2", payload: "p2", replyText: JSON.stringify({ destinationType: "TEXT" }) }] },
  { id: "end", quickReplies: [] },
];
const first = resolveStoredReply(chain, "root1", "p1");
assert.equal(first?.message.id, "form1");
assert.equal(resolveAfterForm(chain, "form1", "FORM", true, false), null);
const leaf = resolveStoredReply(chain, "root1::leaf1", "leaf1");
assert.equal(leaf?.node.destinationType, "TEXT");
assert.equal(resolveAfterForm(chain, leaf!.message.id, "TEXT", false, false)?.id, "image");
assert.equal(resolveStoredReply(chain, "root2", "p2")?.message.id, "form2");
assert.equal(resolveAfterForm(chain, "form2", "TEXT", false, false)?.id, "end");
assert.equal(resolveAfterForm(chain, "form2", "TEXT", false, true), null, "Explicit exit must stop");
assert.equal(resolveAfterForm(chain, "end", "TEXT", false, false), null);
assert.equal(resolveStoredReply(chain, "root2::leaf1", "leaf1"), null, "Do not cross form trees");
