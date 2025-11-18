import * as semver from 'semver';
import { CustomMarketplaceAPI } from './custom-marketplace-api';
import { log } from './util';

/**
 * Result of version validation
 */
export interface VersionValidationResult {
    isValid: boolean;
    serverVersion?: string;
    localVersion: string;
    releaseTag: 'release' | 'alpha' | 'beta';
    message: string;
    recommendation?: string;
}

/**
 * Options for version validation
 */
export interface ValidationOptions {
    extensionId: string;
    localVersion: string;
    autoIncrement?: 'patch' | 'minor' | 'major'; // Auto-increment version type
    releaseTag?: 'release' | 'alpha' | 'beta';
    allowEqual?: boolean; // Allow publishing same version (useful for re-publishing)
}

/**
 * Version validator for custom marketplace
 * Handles version conflict detection and provides recommendations
 */
export class VersionValidator {
    constructor(private marketplaceAPI: CustomMarketplaceAPI) { }

    /**
     * Validate if local version can be published
     */
    async validateVersion(options: ValidationOptions): Promise<VersionValidationResult> {
        const {
            extensionId,
            localVersion,
            releaseTag = 'release',
            allowEqual = false
        } = options;

        try {
            // Query the marketplace for the latest version
            // For production (release), we don't need tag since there's only one version per number
            // For development (alpha/beta), we need tag to distinguish between alpha and beta of same version
            const queryOptions: any = { id: extensionId };
            if (releaseTag !== 'release') {
                queryOptions.tag = releaseTag;
            }

            const plugin = await this.marketplaceAPI.queryPlugin(queryOptions);
            // console.log('plugin:', plugin)
            const result: VersionValidationResult = {
                isValid: false,
                localVersion,
                releaseTag,
                message: '',
                serverVersion: plugin?.latestVersion
            };

            // If no plugin exists on server, allow publishing
            if (!plugin || !plugin.latestVersion) {
                result.isValid = true;
                result.message = `No existing ${releaseTag} version found. Ready to publish ${localVersion}.`;
                return result;
            }

            //服务器最新版本
            const serverVersion = plugin.latestVersion;

            // Extract base versions for comparison (handle alpha-x.x.x format)
            // const extractBaseVersion = (version: string): string => {
            //     const prefixMatch = version.match(/^(alpha|beta)-(.+)$/);
            //     return prefixMatch ? prefixMatch[2] : version;
            // };

            const localBaseVersion = localVersion;
            const serverBaseVersion = serverVersion;

            // Compare versions
            const comparison = semver.compare(localBaseVersion, serverBaseVersion);

            if (comparison > 0) {
                // Local version is higher - good to publish
                result.isValid = true;
                result.message = `Local version ${localVersion} is higher than server version ${serverVersion}. Ready to publish.`;
            } else if (comparison === 0) {
                // Same version
                if (allowEqual) {
                    result.isValid = true;
                    result.message = `Re-publishing same version ${localVersion}. This will overwrite the existing version.`;
                } else {
                    result.isValid = false;
                    result.message = `Local version ${localVersion} already exists on server.`;
                    result.recommendation = this.generateVersionRecommendation(localVersion);
                }
            } else {
                // Local version is lower
                result.isValid = false;
                result.message = `Local version ${localVersion} is lower than server version ${serverVersion}.`;
                result.recommendation = this.generateVersionRecommendation(serverVersion);
            }

            return result;
        } catch (error) {
            throw new Error(`Version validation failed: ${error instanceof Error ? error.message : String(error)}`);
        }
    }

    /**
     * Generate version bump recommendations
     */
    private generateVersionRecommendation(baseVersion: string): string {
        try {
            const cleaned = semver.clean(baseVersion);
            if (!cleaned) {
                return `Please update your version to be higher than ${baseVersion}`;
            }

            const patch = semver.inc(cleaned, 'patch');
            const minor = semver.inc(cleaned, 'minor');
            const major = semver.inc(cleaned, 'major');

            let recommendations = [
                `  • Patch: ${patch} (for bug fixes)`,
                `  • Minor: ${minor} (for new features)`,
                `  • Major: ${major} (for breaking changes)`
            ];

            return `Suggested version bumps:\n${recommendations.join('\n')}\n\nUse --auto-increment to automatically bump the version.`;
        } catch (error) {
            return `Please update your version to be higher than ${baseVersion}`;
        }
    }

    /**
     * Auto-increment version based on bump type
     */
    static bumpVersion(
        currentVersion: string,
        bumpType: 'patch' | 'minor' | 'major',
        releaseTag?: 'alpha' | 'beta'
    ): string {
        // Handle alpha-x.x.x and beta-x.x.x format
        console.log('oldVersion', currentVersion)
        const isVersionWithPrefix = /^(alpha|beta)-/.test(currentVersion);
        let baseVersion = currentVersion;
        let currentPrefix = '';

        if (isVersionWithPrefix) {
            const match = currentVersion.match(/^(alpha|beta)-(.+)$/);
            if (match) {
                currentPrefix = match[1];
                baseVersion = match[2];
            }
        }

        const cleaned = semver.clean(baseVersion);
        if (!cleaned) {
            throw new Error(`Invalid version format: ${currentVersion}`);
        }

        let newVersion: string | null;

        // Regular version bump on the base version
        newVersion = semver.inc(cleaned, bumpType);

        if (!newVersion) {
            throw new Error(`Failed to bump version ${currentVersion} with type ${bumpType}`);
        }

        // Apply release tag prefix if specified
        if (releaseTag) {
            return `${releaseTag}-${newVersion}`;
        } else if (isVersionWithPrefix && !releaseTag) {
            // Keep existing prefix if no new tag specified
            return `${currentPrefix}-${newVersion}`;
        }

        return newVersion;
    }

    /**
     * Validate version format (supports both x.x.x and tag-x.x.x format)
     */
    static isValidVersion(version: string): boolean {
        // Check if it's a prefixed version (alpha-x.x.x or beta-x.x.x)
        const prefixMatch = version.match(/^(alpha|beta)-(.+)$/);
        if (prefixMatch) {
            return semver.valid(prefixMatch[2]) !== null;
        }

        // Regular semantic version
        return semver.valid(version) !== null;
    }

    /**
     * Extract release tag from version string
     */
    static extractReleaseTag(version: string): 'release' | 'alpha' | 'beta' {
        // Check for prefix format (alpha-x.x.x or beta-x.x.x)
        const prefixMatch = version.match(/^(alpha|beta)-/);
        if (prefixMatch) {
            return prefixMatch[1] as 'alpha' | 'beta';
        }

        // Check semver prerelease tags
        const prerelease = semver.prerelease(version);
        if (prerelease && prerelease.length > 0) {
            const tag = prerelease[0];
            if (typeof tag === 'string') {
                if (tag.includes('alpha')) return 'alpha';
                if (tag.includes('beta')) return 'beta';
            }
        }

        return 'release';
    }

    /**
     * Display validation result to user
     */
    static displayValidationResult(result: VersionValidationResult): void {
        const { isValid, message, recommendation } = result;

        if (isValid) {
            log.done(' Version validation passed.');
        } else {
            log.error(' Version validation failed:');
            log.error(`   ${message}`);

            if (recommendation) {
                log.warn('\n💡 Recommendations:');
                log.info(recommendation);
            }
        }
    }
}
