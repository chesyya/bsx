import * as semver from 'semver';
import parseSemver from 'parse-semver';

const nameRegex = /^[a-z0-9][a-z0-9\-]*$/i;

export function validatePublisher(publisher: string | undefined): string {
	if (!publisher) {
		throw new Error(
			`Missing publisher name. Learn more: https://code.visualstudio.com/api/working-with-extensions/publishing-extension#publishing-extensions`
		);
	}

	if (!nameRegex.test(publisher)) {
		throw new Error(
			`Invalid publisher name '${publisher}'. Expected the identifier of a publisher, not its human-friendly name. Learn more: https://code.visualstudio.com/api/working-with-extensions/publishing-extension#publishing-extensions`
		);
	}

	return publisher;
}

export function validateExtensionName(name: string | undefined): string {
	if (!name) {
		console.log(name)
		throw new Error(`Missing extension name`);
	}

	if (!nameRegex.test(name)) {
		console.log(name)
		throw new Error(`Invalid extension name '${name}'`);
	}

	return name;
}

export function validateVersion(version: string | undefined): string {
	if (!version) {
		throw new Error(`Missing extension version`);
	}

	if (!semver.valid(version)) {
		throw new Error(`Invalid extension version '${version}'`);
	}

	return version;
}

export function validateEngineCompatibility(version: string | undefined): string {
	if (!version) {
		throw new Error(`Missing baosky engine compatibility version`);
	}

	if (!/^\*$|^(\^|>=)?((\d+)|x)\.((\d+)|x)\.((\d+)|x)(\-.*)?$/.test(version)) {
		throw new Error(`Invalid baosky engine compatibility version '${version}'`);
	}

	return version;
}

/**
 * User shouldn't use a newer version of @types/baosky than the one specified in engines.baosky
 *
 * NOTE: This is enforced at the major and minor level. Since we don't have control over the patch
 * version (it's auto-incremented by DefinitelyTyped), we don't look at the patch version at all.
 */
export function validateBaoSkyTypesCompatibility(engineVersion: string, typeVersion: string): void {
	if (engineVersion === '*') {
		return;
	}

	if (!typeVersion) {
		throw new Error(`Missing @types/baosky version`);
	}

	let plainEngineVersion: string, plainTypeVersion: string;

	try {
		const engineSemver = parseSemver(`baosky@${engineVersion}`);
		plainEngineVersion = engineSemver.version;
	} catch (err) {
		throw new Error('Failed to parse semver of engines.baosky');
	}

	try {
		const typeSemver = parseSemver(`@types/baosky@${typeVersion}`);
		plainTypeVersion = typeSemver.version;
	} catch (err) {
		throw new Error('Failed to parse semver of @types/baosky');
	}

	// For all `x`, use smallest version for comparison
	plainEngineVersion = plainEngineVersion.replace(/x/g, '0');

	const [typeMajor, typeMinor] = plainTypeVersion.split('.').map(x => {
		try {
			return parseInt(x);
		} catch (err) {
			return 0;
		}
	});
	const [engineMajor, engineMinor] = plainEngineVersion.split('.').map(x => {
		try {
			return parseInt(x);
		} catch (err) {
			return 0;
		}
	});

	const error = new Error(
		`@types/baosky ${typeVersion} greater than engines.baosky ${engineVersion}. Either upgrade engines.baosky or use an older @types/baosky version`
	);

	if (typeMajor > engineMajor) {
		throw error;
	}
	if (typeMajor === engineMajor && typeMinor > engineMinor) {
		throw error;
	}
}
