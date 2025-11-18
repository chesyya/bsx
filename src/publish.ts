import * as fs from 'fs';
import { promisify } from 'util';
import * as semver from 'semver';
import { pack, readManifest, prepublish, signPackage, createSignatureArchive } from './package';
import * as tmp from 'tmp';
import { IVerifyPatOptions, getPublisher } from './store';
import { log, patchOptionsWithManifest } from './util';
import { ManifestPackage, ManifestPublish } from './manifest';
import { readBSXPackage } from './zip';
import { validatePublisher } from './validation';
import { basename } from 'path';
import { IterableBackoff, handleWhen, retry } from 'cockatiel';
import { getAzureCredentialAccessToken } from './auth';
import { CustomMarketplaceAPI, MarketplaceConfig } from './custom-marketplace-api';
import { VersionValidator } from './version-validator';
import FormData from 'form-data';

const tmpName = promisify(tmp.tmpName);

function getCustomMarketplaceConfig(): MarketplaceConfig {
	// Built-in server addresses (can be overridden by environment variables)
	const config: MarketplaceConfig = {
		devServerUrl: process.env.BSCE_DEV_SERVER_URL || 'http://localhost:8083/plugin/upload',
		devQueryUrl: process.env.BSCE_DEV_QUERY_URL || 'http://localhost:8083/plugin/selectByExtensionId',
		devUnpublishUrl: process.env.BSCE_DEV_UNPUBLISH_URL || '',
		prodServerUrl: process.env.BSCE_PROD_SERVER_URL || 'http://10.25.111.169:8083/plugin/publish',
		prodQueryUrl: process.env.BSCE_PROD_QUERY_URL || 'http://10.25.111.169:8083/plugin/query',
		prodUnpublishUrl: process.env.BSCE_PROD_UNPUBLISH_URL || 'http://10.25.111.169:8083/plugin/unpublish',
		timeout: parseInt(process.env.BSCE_MARKETPLACE_TIMEOUT || '30000'),
		retryAttempts: parseInt(process.env.BSCE_MARKETPLACE_RETRIES || '3')
	};

	return config;
}

/**
 * Validate version against custom marketplace
 */
async function validateVersionWithCustomMarketplace(
	manifest: ManifestPackage,
	options: IPublishOptions
): Promise<{ api: CustomMarketplaceAPI, newOptions: IPublishOptions }> {
	const marketplaceConfig = getCustomMarketplaceConfig();
	let newOptions: IPublishOptions | undefined = undefined;
	// let packagePath = options.packagePath ?? cwd;
	// if (options.targets) {
	// 	const target = options.targets[0];
	// 	packagePath = await getPackagePath(cwd, manifest, { ...options, target, packagePath: undefined });
	// }
	// else
	// 	packagePath = await getPackagePath(cwd, manifest, { ...options, packagePath: undefined });
	// console.log(`📦 Package path: ${packagePath}`);
	const releaseTag = options.releaseTag || 'alpha';
	const extensionId = `${manifest.publisher}.${manifest.name}`;
	const versionToValidate = options.version || manifest.version;

	log.info(`🔍 Validating version ${versionToValidate} against custom marketplace (${releaseTag})...`);
	const api = new CustomMarketplaceAPI(marketplaceConfig);
	const validator = new VersionValidator(api);

	const validationResult = await validator.validateVersion({
		extensionId,
		localVersion: versionToValidate,
		releaseTag,
		allowEqual: options.skipDuplicate
	});
	if (!validationResult.isValid && options.autoIncrement) {
		log.info(`🔧 Auto-incrementing version due to validation failure...`);
		const newVersion = VersionValidator.bumpVersion(
			validationResult.serverVersion ?? versionToValidate,
			options.autoIncrement,
			releaseTag !== 'release' ? releaseTag : undefined
		);
		log.info(`📈 New version after auto-increment: ${newVersion}`);

		validationResult.localVersion = newVersion;
		validationResult.isValid = true; // Now valid after increment
		newOptions = { ...options, version: newVersion, updatePackageJson: false }; // Update options with new version
	}

	VersionValidator.displayValidationResult(validationResult);

	if (!validationResult.isValid) {
		if (options.autoIncrement) {
			throw new Error('Version validation failed even with auto-increment. Please review the validation result above.');
		} else {
			log.info('\n💡 You can use --auto-increment [patch | minor | major] to automatically fix version conflicts.');
			throw new Error('Version validation failed. Use --auto-increment or manually update your version.');
		}
	}
	return { api, newOptions: newOptions ?? options };
}

/**
 * Options for the `publish` function.
 * @public
 */
export interface IPublishOptions {
	readonly packagePath?: string[];
	readonly version?: string;
	readonly targets?: string[];
	readonly ignoreOtherTargetFolders?: boolean;
	readonly commitMessage?: string;
	readonly gitTagVersion?: boolean;
	readonly updatePackageJson?: boolean;

	/**
	 * The location of the extension in the file system.
	 *
	 * Defaults to `process.cwd()`.
	 */
	readonly cwd?: string;
	readonly readmePath?: string;
	readonly changelogPath?: string;
	readonly githubBranch?: string;
	readonly gitlabBranch?: string;

	/**
	 * The base URL for links detected in Markdown files.
	 */
	readonly baseContentUrl?: string;

	/**
	 * The base URL for images detected in Markdown files.
	 */
	readonly baseImagesUrl?: string;

	/**
	 * Should use Yarn instead of NPM.
	 */
	readonly useYarn?: boolean;
	readonly dependencyEntryPoints?: string[];
	readonly ignoreFile?: string;

	/**
	 * Recurse into symlinked directories instead of treating them as files
	 */
	readonly followSymlinks?: boolean;

	/**
	 * The Personal Access Token to use.
	 *
	 * Defaults to the stored one.
	 */
	readonly pat?: string;
	readonly azureCredential?: boolean;
	readonly allowProposedApi?: boolean;
	readonly noVerify?: boolean;
	readonly allowProposedApis?: string[];
	readonly allowAllProposedApis?: boolean;
	readonly allowPackageSecrets?: string[];
	readonly allowPackageAllSecrets?: boolean;
	readonly allowPackageEnvFile?: boolean;
	readonly dependencies?: boolean;
	readonly preRelease?: boolean;
	readonly releaseTag?: 'release' | 'alpha' | 'beta';
	readonly autoIncrement?: 'patch' | 'minor' | 'major'; // 1.2.3，patch影响3，minor影响2，major影响1
	readonly allowStarActivation?: boolean;
	readonly allowMissingRepository?: boolean;
	readonly allowUnusedFilesPattern?: boolean;
	readonly skipDuplicate?: boolean;
	readonly skipLicense?: boolean;

	readonly sigzipPath?: string[];
	readonly manifestPath?: string[];
	readonly signaturePath?: string[];
	readonly signTool?: string;
}

export async function publish(options: IPublishOptions = {}): Promise<any> {
	//检查版本信息
	const cwd = options.cwd || process.cwd();
	const manifest = await readManifest(cwd);
	let updatedOptions = { ...options };

	// Validate version with custom marketplace if configured
	const { api, newOptions } = await validateVersionWithCustomMarketplace(manifest, updatedOptions);
	// await versionBump(updatedOptions);

	if (newOptions.packagePath) {
		if (newOptions.version) {
			throw new Error(`Both options not supported simultaneously: 'packagePath' and 'version'.`);
		} else if (options.targets) {
			throw new Error(
				`Both options not supported simultaneously: 'packagePath' and 'target'. Use 'bsce package --target <target>' to first create a platform specific package, then use 'bsce publish --packagePath <path>' to publish it.`
			);
		}

		if (newOptions.manifestPath || newOptions.signaturePath) {
			if (newOptions.packagePath.length !== newOptions.manifestPath?.length || newOptions.packagePath.length !== newOptions.signaturePath?.length) {
				throw new Error(`Either all packages must be signed or none of them.`);
			}
		}
		for (let index = 0; index < newOptions.packagePath.length; index++) {
			const packagePath = newOptions.packagePath[index];
			const bsx = await readBSXPackage(packagePath);
			let target: string | undefined;

			try {
				target = bsx.xmlManifest.PackageManifest.Metadata[0].Identity[0].$.TargetPlatform ?? undefined;
			} catch (err) {
				throw new Error(`Invalid extension BSX manifest. ${err}`);
			}

			if (newOptions.preRelease) {
				let isPreReleasePackage = false;
				try {
					isPreReleasePackage = !!bsx.xmlManifest.PackageManifest.Metadata[0].Properties[0].Property.some(
						p => p.$.Id === 'Microsoft.VisualStudio.Code.PreRelease'
					);
				} catch (err) {
					throw new Error(`Invalid extension BSX manifest. ${err}`);
				}
				if (!isPreReleasePackage) {
					throw new Error(
						`Cannot use '--pre-release' flag with a package that was not packaged as pre-release. Please package it using the '--pre-release' flag and publish again.`
					);
				}
			}
			const manifestValidated = validateManifestForPublishing(bsx.manifest, newOptions);

			let sigzipPath: string | undefined;
			if (newOptions.manifestPath?.[index] && newOptions.signaturePath?.[index]) {
				sigzipPath = await createSignatureArchive(newOptions.manifestPath[index], newOptions.signaturePath[index]);
			}

			if (!sigzipPath) {
				sigzipPath = newOptions.sigzipPath?.[index];
			}

			if (!sigzipPath && newOptions.signTool) {
				sigzipPath = await signPackage(packagePath, newOptions.signTool);
			}

			await _publish(api, packagePath, manifestValidated, { ...newOptions, target });
		}
	} else {
		const cwd = newOptions.cwd || process.cwd();
		const manifest = await readManifest(cwd);
		patchOptionsWithManifest(newOptions, manifest);

		// Validate marketplace requirements before prepublish to avoid unnecessary work
		validateManifestForPublishing(manifest, newOptions);

		await prepublish(cwd, manifest, newOptions.useYarn);

		if (newOptions.targets) {
			for (const target of newOptions.targets) {
				const packagePath = await tmpName();
				const packageResult = await pack({ ...newOptions, target, packagePath });
				const manifestValidated = validateManifestForPublishing(packageResult.manifest, newOptions);
				await _publish(api, packagePath, manifestValidated, { ...newOptions, target });
			}
		} else {
			const packagePath = await tmpName();
			const packageResult = await pack({ ...newOptions, packagePath });
			const manifestValidated = validateManifestForPublishing(packageResult.manifest, newOptions);
			await _publish(api, packagePath, manifestValidated, newOptions);
		}
	}
}

export interface IInternalPublishOptions {
	readonly target?: string;
	readonly pat?: string;
	readonly allowProposedApi?: boolean;
	readonly noVerify?: boolean;
	readonly allowProposedApis?: string[];
	readonly allowAllProposedApis?: boolean;
	readonly skipDuplicate?: boolean;
	readonly autoIncrement?: 'patch' | 'minor' | 'major'; // 1.2.3，patch影响3，minor影响2，major影响1
	readonly releaseTag?: 'release' | 'alpha' | 'beta';
	readonly version?: string; // If provided, overrides the version in the manifest
}

async function _publish(api: CustomMarketplaceAPI, packagePath: string, manifest: ManifestPublish, options: IInternalPublishOptions) {

	// Handle auto-increment and version validation
	let updatedOptions = { ...options };
	// const pat = await getPAT(manifest.publisher, options);

	// const api = await getGalleryAPI(pat);
	const packageStream = fs.createReadStream(`${packagePath}.bsx`);
	console.log(`📦 Reading package from: ${packagePath}`);
	const name = `${manifest.publisher}.${manifest.name}`;
	const description = options.target
		? `${name} (${options.target}) v${manifest.version}`
		: `${name} v${manifest.version}`;

	log.info(`Publishing '${description}'...`);

	try {
		log.info(`Plugin URL (might take a few minutes)`);
		await _publishSignedPackage(api, basename(packagePath), packageStream, updatedOptions.releaseTag || 'alpha', updatedOptions.pat);
	} catch (err: any) {
		const message = (err && err.message) || '';

		if (/Personal Access Token used has expired/.test(message)) {
			err.message = `${err.message}\n\nYou're using an expired Personal Access Token, please get a new PAT.\nMore info: https://aka.ms/vscodepat`;
		} else if (/Invalid Resource/.test(message)) {
			err.message = `${err.message}\n\nYou're likely using an expired Personal Access Token, please get a new PAT.\nMore info: https://aka.ms/vscodepat`;
		}

		throw err;
	}


	// log.done(`Published ${description}.`);
}

async function _publishSignedPackage(
	api: CustomMarketplaceAPI,
	packageName: string,
	packageStream: fs.ReadStream,
	tag: 'release' | 'alpha' | 'beta',
	pat?: string
) {
	const form = new FormData();

	// 直接使用 'file' 字段名，匹配 API 要求
	form.append('file', packageStream, `${packageName}.bsx`);
	// 调试：检查 FormData 内容

	console.log(`Publishing package: ${packageName}`);

	const publishWithRetry = retry(handleWhen(err => err.message.includes('timeout')), {
		maxAttempts: 3,
		backoff: new IterableBackoff([5_000, 10_000, 20_000])
	});

	if (!pat)
		throw new Error('未找到登录令牌')

	return await publishWithRetry.execute(async () => {
		const response = await api.publishExtensionWithPublisherSignature(
			form,
			tag,
			pat
		);

		// 根据 response 判断是否需要重试
		if (response.status === 200 && response.data?.msg === '操作成功') {
			return response;
		} else {
			throw new Error(`Publish failed with response: ${JSON.stringify(response.data.msg)}`);
		}
	});
}

/**
 * Options for the `unpublish` function.
 * @public
 */
export interface IUnpublishOptions extends IPublishOptions {
	id: string;
	force?: boolean;
	readonly tag?: 'release' | 'alpha' | 'beta';
}

export async function unpublish(options: IUnpublishOptions = { id: '' }): Promise<any> {
	let pluginId: string;
	let version: string = '';

	if (options.id) {
		[pluginId, version] = options.id.split('@')
	} else {
		const manifest = await readManifest(options.cwd);
		const publisher = validatePublisher(manifest.publisher);
		const name = manifest.name;
		pluginId = `${publisher}.${name}`
	}
	const marketplaceConfig = getCustomMarketplaceConfig();
	const api = new CustomMarketplaceAPI(marketplaceConfig);;

	await api.unpublishExtension(pluginId, version, options.tag, options.pat!);
}

function validateManifestForPublishing(manifest: ManifestPackage, options: IInternalPublishOptions): ManifestPublish {
	if (manifest.enableProposedApi && !options.allowAllProposedApis && !options.noVerify) {
		throw new Error(
			"Extensions using proposed API (enableProposedApi: true) can't be published to the Marketplace. Use --allow-all-proposed-apis to bypass. https://code.visualstudio.com/api/advanced-topics/using-proposed-api"
		);
	}

	if (manifest.enabledApiProposals && !options.allowAllProposedApis && !options.noVerify && manifest.enabledApiProposals?.some(p => !options.allowProposedApis?.includes(p))) {
		throw new Error(
			`Extensions using unallowed proposed API (enabledApiProposals: [${manifest.enabledApiProposals}], allowed: [${options.allowProposedApis ?? []}]) can't be published to the Marketplace. Use --allow-proposed-apis <APIS...> or --allow-all-proposed-apis to bypass. https://code.visualstudio.com/api/advanced-topics/using-proposed-api`
		);
	}

	if (semver.prerelease(manifest.version)) {
		throw new Error(`The VS Marketplace doesn't support prerelease versions: '${manifest.version}'. Checkout our pre-release versioning recommendation here: https://code.visualstudio.com/api/working-with-extensions/publishing-extension#prerelease-extensions`);
	}
	return { ...manifest, publisher: validatePublisher(manifest.publisher) };
}

export async function getPAT(publisher: string, options: IPublishOptions | IUnpublishOptions | IVerifyPatOptions): Promise<string> {
	if (options.pat) {
		return options.pat;
	}

	if (options.azureCredential) {
		return await getAzureCredentialAccessToken();
	}

	return (await getPublisher(publisher)).pat;
}
