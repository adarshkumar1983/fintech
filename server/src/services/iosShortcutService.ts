import { execFile } from 'child_process';
import crypto from 'crypto';
import fs from 'fs/promises';
import os from 'os';
import path from 'path';
import { promisify } from 'util';

const execFileAsync = promisify(execFile);

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function getLanIpv4Address(): string | null {
  const interfaces = os.networkInterfaces();
  for (const name of Object.keys(interfaces)) {
    const entries = interfaces[name];
    if (!entries) continue;
    for (const entry of entries) {
      if (entry.family === 'IPv4' && !entry.internal) {
        return entry.address;
      }
    }
  }
  return null;
}

function buildActionOutputToken(uuid: string, outputName: string): string {
  return `<dict>
									<key>Value</key>
									<dict>
										<key>attachmentsByRange</key>
										<dict>
											<key>{0, 1}</key>
											<dict>
												<key>OutputName</key>
												<string>${escapeXml(outputName)}</string>
												<key>OutputUUID</key>
												<string>${uuid}</string>
												<key>Type</key>
												<string>ActionOutput</string>
											</dict>
										</dict>
										<key>string</key>
										<string>&#xFFFC;</string>
									</dict>
									<key>WFSerializationType</key>
									<string>WFTextTokenString</string>
								</dict>`;
}

/**
 * Builds an easy-to-edit Apple Shortcut XML plist with labeled Text blocks
 * (Webhook URL, Ingest Token, and SMS Text) plus import-time setup questions.
 */
export function buildShortcutPlistXml(params: {
  webhookUrl: string;
  ingestToken: string;
}): string {
  const safeUrl = escapeXml(params.webhookUrl);
  const safeToken = escapeXml(params.ingestToken);

  const urlBlockUuid = crypto.randomUUID().toUpperCase();
  const tokenBlockUuid = crypto.randomUUID().toUpperCase();
  const smsTextBlockUuid = crypto.randomUUID().toUpperCase();

  const commentText = escapeXml(
    [
      'DebitTrack Auto SMS Sync (Easy-Edit Version)',
      '1. Edit "Webhook URL" below anytime your Wi-Fi IP or ngrok URL changes.',
      '2. Keep "Ingest Token" matching your DebitTrack dashboard.',
      '3. In iPhone Shortcuts -> Automation -> Message -> Run Immediately -> Run Shortcut -> set Input = Shortcut Input.',
    ].join('\n')
  );

  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
	<key>WFWorkflowActions</key>
	<array>
		<dict>
			<key>WFWorkflowActionIdentifier</key>
			<string>is.workflow.actions.comment</string>
			<key>WFWorkflowActionParameters</key>
			<dict>
				<key>WFCommentActionText</key>
				<string>${commentText}</string>
			</dict>
		</dict>
		<dict>
			<key>WFWorkflowActionIdentifier</key>
			<string>is.workflow.actions.gettext</string>
			<key>WFWorkflowActionParameters</key>
			<dict>
				<key>CustomOutputName</key>
				<string>Webhook URL</string>
				<key>UUID</key>
				<string>${urlBlockUuid}</string>
				<key>WFTextActionText</key>
				<string>${safeUrl}</string>
			</dict>
		</dict>
		<dict>
			<key>WFWorkflowActionIdentifier</key>
			<string>is.workflow.actions.gettext</string>
			<key>WFWorkflowActionParameters</key>
			<dict>
				<key>CustomOutputName</key>
				<string>Ingest Token</string>
				<key>UUID</key>
				<string>${tokenBlockUuid}</string>
				<key>WFTextActionText</key>
				<string>${safeToken}</string>
			</dict>
		</dict>
		<dict>
			<key>WFWorkflowActionIdentifier</key>
			<string>is.workflow.actions.gettext</string>
			<key>WFWorkflowActionParameters</key>
			<dict>
				<key>CustomOutputName</key>
				<string>SMS Text</string>
				<key>UUID</key>
				<string>${smsTextBlockUuid}</string>
				<key>WFTextActionText</key>
				<dict>
					<key>Value</key>
					<dict>
						<key>attachmentsByRange</key>
						<dict>
							<key>{0, 1}</key>
							<dict>
								<key>Type</key>
								<string>ExtensionInput</string>
							</dict>
						</dict>
						<key>string</key>
						<string>&#xFFFC;</string>
					</dict>
					<key>WFSerializationType</key>
					<string>WFTextTokenString</string>
				</dict>
			</dict>
		</dict>
		<dict>
			<key>WFWorkflowActionIdentifier</key>
			<string>is.workflow.actions.downloadurl</string>
			<key>WFWorkflowActionParameters</key>
			<dict>
				<key>ShowHeaders</key>
				<true/>
				<key>WFHTTPBodyType</key>
				<string>Json</string>
				<key>WFHTTPHeaders</key>
				<dict>
					<key>Value</key>
					<dict>
						<key>WFDictionaryFieldValueItems</key>
						<array>
							<dict>
								<key>WFItemType</key>
								<integer>0</integer>
								<key>WFKey</key>
								<dict>
									<key>Value</key>
									<dict>
										<key>string</key>
										<string>x-ingest-token</string>
									</dict>
									<key>WFSerializationType</key>
									<string>WFTextTokenString</string>
								</dict>
								<key>WFValue</key>
								${buildActionOutputToken(tokenBlockUuid, 'Ingest Token')}
							</dict>
						</array>
					</dict>
					<key>WFSerializationType</key>
					<string>WFDictionaryFieldValue</string>
				</dict>
				<key>WFHTTPMethod</key>
				<string>POST</string>
				<key>WFJSONValues</key>
				<dict>
					<key>Value</key>
					<dict>
						<key>WFDictionaryFieldValueItems</key>
						<array>
							<dict>
								<key>WFItemType</key>
								<integer>0</integer>
								<key>WFKey</key>
								<dict>
									<key>Value</key>
									<dict>
										<key>string</key>
										<string>body</string>
									</dict>
									<key>WFSerializationType</key>
									<string>WFTextTokenString</string>
								</dict>
								<key>WFValue</key>
								${buildActionOutputToken(smsTextBlockUuid, 'SMS Text')}
							</dict>
						</array>
					</dict>
					<key>WFSerializationType</key>
					<string>WFDictionaryFieldValue</string>
				</dict>
				<key>WFURL</key>
				${buildActionOutputToken(urlBlockUuid, 'Webhook URL')}
			</dict>
		</dict>
	</array>
	<key>WFWorkflowClientVersion</key>
	<string>2605.0.5</string>
	<key>WFWorkflowHasShortcutInputVariables</key>
	<true/>
	<key>WFWorkflowIcon</key>
	<dict>
		<key>WFWorkflowIconGlyphNumber</key>
		<integer>59771</integer>
		<key>WFWorkflowIconStartColor</key>
		<integer>4282601983</integer>
	</dict>
	<key>WFWorkflowImportQuestions</key>
	<array>
		<dict>
			<key>ActionIndex</key>
			<integer>1</integer>
			<key>Category</key>
			<string>Parameter</string>
			<key>DefaultValue</key>
			<string>${safeUrl}</string>
			<key>ParameterKey</key>
			<string>WFTextActionText</string>
			<key>Text</key>
			<string>DebitTrack Webhook URL (update if your Wi-Fi IP or ngrok URL changes):</string>
		</dict>
		<dict>
			<key>ActionIndex</key>
			<integer>2</integer>
			<key>Category</key>
			<string>Parameter</string>
			<key>DefaultValue</key>
			<string>${safeToken}</string>
			<key>ParameterKey</key>
			<string>WFTextActionText</string>
			<key>Text</key>
			<string>DebitTrack Ingest Token (pre-filled):</string>
		</dict>
	</array>
	<key>WFWorkflowInputContentItemClasses</key>
	<array>
		<string>WFStringContentItem</string>
		<string>WFMessageContentItem</string>
	</array>
	<key>WFWorkflowNoInputBehavior</key>
	<dict>
		<key>Name</key>
		<string>WFWorkflowNoInputBehaviorAskForInput</string>
		<key>Parameters</key>
		<dict>
			<key>ItemClass</key>
			<string>WFStringContentItem</string>
		</dict>
	</dict>
	<key>WFWorkflowMinimumClientVersion</key>
	<integer>900</integer>
	<key>WFWorkflowMinimumClientVersionString</key>
	<string>900</string>
	<key>WFWorkflowOutputContentItemClasses</key>
	<array/>
	<key>WFWorkflowTypes</key>
	<array>
		<string>Watch</string>
		<string>NCWidget</string>
	</array>
</dict>
</plist>`;
}

export class ShortcutSigningUnavailableError extends Error {
  constructor(
    message = 'Apple Shortcut signing is only available when the server runs on macOS. On Linux cloud hosts, update your existing iPhone Shortcut Webhook URL or create it manually in the Shortcuts app using the URL and x-ingest-token above.'
  ) {
    super(message);
    this.name = 'ShortcutSigningUnavailableError';
  }
}

export function isShortcutSigningSupported(): boolean {
  return process.platform === 'darwin';
}

const SIGNED_TEMPLATE_PATH = path.resolve(
  __dirname,
  '../../assets/DebitTrack-SMS-Ingest.shortcut'
);

async function readSignedTemplateBuffer(): Promise<Buffer | null> {
  try {
    return await fs.readFile(SIGNED_TEMPLATE_PATH);
  } catch {
    return null;
  }
}

/**
 * Builds and signs an Apple `.shortcut` file pre-configured with the user's ingest URL and token.
 * Falls back to the bundled Apple-signed template on Linux/cloud hosts so iOS still imports cleanly.
 */
export async function generateSignedShortcutBuffer(params: {
  webhookUrl: string;
  ingestToken: string;
}): Promise<{ buffer: Buffer; signed: boolean; isTemplate: boolean }> {
  if (!isShortcutSigningSupported()) {
    const template = await readSignedTemplateBuffer();
    if (template) {
      return { buffer: template, signed: true, isTemplate: true };
    }
    throw new ShortcutSigningUnavailableError();
  }

  const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'debittrack-shortcut-'));
  const xmlPath = path.join(tempDir, 'shortcut.xml');
  const unsignedPath = path.join(tempDir, 'unsigned.shortcut');
  const signedPath = path.join(tempDir, 'signed.shortcut');

  try {
    const xml = buildShortcutPlistXml(params);
    await fs.writeFile(xmlPath, xml, 'utf8');

    await execFileAsync('plutil', ['-convert', 'binary1', xmlPath, '-o', unsignedPath]);

    await execFileAsync('shortcuts', [
      'sign',
      '--mode',
      'anyone',
      '--input',
      unsignedPath,
      '--output',
      signedPath,
    ]);
    const signedBuffer = await fs.readFile(signedPath);
    return { buffer: signedBuffer, signed: true, isTemplate: false };
  } catch (err) {
    const code = (err as { code?: string | number })?.code;
    const msg = err instanceof Error ? err.message : '';
    if (code === 'ENOENT' || /NSURLErrorDomain/i.test(msg)) {
      const template = await readSignedTemplateBuffer();
      if (template) {
        return { buffer: template, signed: true, isTemplate: true };
      }
      throw new ShortcutSigningUnavailableError(
        'Apple Shortcut signing service is currently unavailable on this server. Update your existing iPhone Shortcut Webhook URL or add the shortcut manually in the iPhone Shortcuts app using the URL and token above.'
      );
    }
    throw err;
  } finally {
    await fs.rm(tempDir, { recursive: true, force: true });
  }
}
