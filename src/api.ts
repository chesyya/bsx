import { publish as _publish, IPublishOptions, unpublish as _unpublish, IUnpublishOptions } from './publish';
import { packageCommand, listFiles as _listFiles, IPackageOptions } from './package';

/**
 * @deprecated prefer IPackageOptions instead
 * @public
 */
export type IBaseBSXOptions = Pick<
	IPackageOptions,
	'baseContentUrl' | 'baseImagesUrl' | 'githubBranch' | 'gitlabBranch' | 'useYarn' | 'target' | 'preRelease'
>;

/**
 * @deprecated prefer IPackageOptions instead
 * @public
 */
export type ICreateBSXOptions = Pick<IPackageOptions, 'cwd' | 'packagePath'> & IBaseBSXOptions;

/**
 * The supported list of package managers.
 * @public
 */
export enum PackageManager {
	Npm,
	Yarn,
	None,
}

/**
 * Options for the `listFiles` function.
 * @public
 */
export interface IListFilesOptions {
	/**
	 * The working directory of the extension. Defaults to `process.cwd()`.
	 */
	cwd?: string;

	/**
	 * The package manager to use. Defaults to `PackageManager.Npm`.
	 */
	packageManager?: PackageManager;

	/**
	 * A subset of the top level dependencies which should be included. The
	 * default is `undefined` which include all dependencies, an empty array means
	 * no dependencies will be included.
	 */
	packagedDependencies?: string[];

	/**
	 * The location of an alternative .bsxignore file to be used.
	 * The `.bsxignore` file located at the root of the project will be taken
	 * instead, if none is specified.
	 */
	ignoreFile?: string;
}

export type { IPackageOptions } from './package';

/**
 * Creates a BSX from the extension in the current working directory.
 * @public
 */
export function createBSX(options: IPackageOptions = {}): Promise<any> {
	return packageCommand(options);
}

export type { IPublishOptions } from './publish';

/**
 * Publishes the extension in the current working directory.
 * @public
 */
export function publish(options: IPublishOptions = {}): Promise<any> {
	return _publish(options);
}

/**
 * Lists the files included in the extension's package.
 * @public
 */
export function listFiles(options: IListFilesOptions = {}): Promise<string[]> {
	return _listFiles({
		...options,
		useYarn: options.packageManager === PackageManager.Yarn,
		dependencies: options.packageManager !== PackageManager.None,
	});
}

/**
 * Options for the `publishBSX` function.
 * @public
 */
export type IPublishBSXOptions = IPublishOptions & Pick<IPackageOptions, 'target'>;

/**
 * Publishes a pre-build BSX.
 * @public
 */
export function publishBSX(packagePath: string | string[], options: IPublishBSXOptions = {}): Promise<any> {
	return _publish({
		packagePath: typeof packagePath === 'string' ? [packagePath] : packagePath,
		...options,
		targets: typeof options.target === 'string' ? [options.target] : undefined,
		...{ target: undefined },
	});
}

/**
 * Options for the `unpublishBSX` function.
 * @public
 */
export type IUnpublishBSXOptions = IPublishOptions & Pick<IUnpublishOptions, 'id'>;

/**
 * Deletes a specific extension from the marketplace.
 * @public
 */
export function unpublishBSX(options: IUnpublishBSXOptions = { id: '' }): Promise<any> {
	return _unpublish({ force: true, ...options });
}
