import { HttpClient, HttpClientResponse } from 'typed-rest-client/HttpClient';
import FormData from 'form-data';
import axios from 'axios';

export interface UnpublishOptions {
    publisher: string;
    name: string;
    version?: string; // If not provided, unpublish latest version
    tag?: 'release' | 'alpha' | 'beta';
    force?: boolean; // Force unpublish even if there are dependencies
}

/**
 * Response format for unpublish operation
 */
export interface UnpublishResponse {
    success: boolean;
    message: string;
    unpublishedVersions?: string[];
}

/**
 * VSX plugin Raw format (compatible with Open-VSX API)
 */
export interface VSXExtensionRaw {
    namespaceUrl: string;
    reviewsUrl: string;
    name: string;
    namespace: string;
    publishedBy: {
        loginName: string;
        fullName: string;
        avatarUrl: string;
        homepage: string;
        provider: string;
    };
    preRelease: boolean;
    namespaceAccess: string;
    files: {
        download: string;
        manifest: string;
        readme: string;
        license: string;
        icon: string;
    };
    allVersions: { [version: string]: string };
    allVersionsUrl?: string;
    averageRating?: number;
    downloadCount: number;
    reviewCount: number;
    latestVersion: string;
    timestamp: string;
    preview?: boolean;
    verified?: boolean;
    displayName?: string;
    namespaceDisplayName: string;
    description?: string;
    categories?: string[];
    extensionKind?: string[];
    tags?: string[];
    license?: string;
    homepage?: string;
    repository?: string;
    markdown?: string;
    galleryTheme?: string;
    url?: string;
    engines?: { [engine: string]: string };
}

/**
 * Custom plugin interface (extends VSX format)
 */
export interface CustomExtension extends VSXExtensionRaw {
    id?: string;
    publisher?: string;
    releaseTag?: 'release' | 'alpha' | 'beta';
}

/**
 * Response format for plugin query
 */
export interface ExtensionQueryResponse {
    plugin: CustomExtension | null;
}

/**
 * Response format for plugin search
 */
export interface ExtensionSearchResponse {
    extensions: CustomExtension[];
    totalCount: number;
}

/**
 * Options for querying extensions
 */
export interface QueryOptions {
    id: string;
    tag?: 'release' | 'alpha' | 'beta';
    includeAllVersions?: boolean;
}

/**
 * Options for searching extensions
 */
export interface SearchOptions {
    tag: string | string[];
    releaseTag?: 'release' | 'alpha' | 'beta';
}

/**
 * Configuration for the custom marketplace API
 */
export interface MarketplaceConfig {
    devServerUrl: string;  // For alpha/beta versions
    prodServerUrl: string; // For release versions
    devQueryUrl: string;       // Legacy: fallback URL
    prodQueryUrl: string;      // Legacy: fallback URL
    prodUnpublishUrl: string;
    devUnpublishUrl: string;
    timeout?: number;
    retryAttempts?: number;
}

/**
 * Custom Marketplace API client
 * Provides integration with custom plugin marketplace instead of Microsoft's
 */
export class CustomMarketplaceAPI {
    private readonly client: HttpClient;
    private readonly devServerUrl: string;
    private readonly devQueryUrl: string;
    private readonly devUnpublishUrl: string;
    private readonly prodServerUrl: string;
    private readonly prodQueryUrl: string;
    private readonly prodUnpublishUrl: string;
    private readonly timeout: number;
    private readonly retryAttempts: number;

    constructor(config: MarketplaceConfig) {
        // Support dual server architecture
        this.devServerUrl = config.devServerUrl?.replace(/\/$/, '');
        this.devQueryUrl = config.devQueryUrl?.replace(/\/$/, '');
        this.prodServerUrl = config.prodServerUrl?.replace(/\/$/, '');
        this.prodQueryUrl = config.prodQueryUrl?.replace(/\/$/, '');
        this.prodUnpublishUrl = config.prodUnpublishUrl?.replace(/\/$/, '');
        this.devUnpublishUrl = config.devUnpublishUrl?.replace(/\/$/, '');
        this.timeout = config.timeout || 30000;
        this.retryAttempts = config.retryAttempts || 3;

        this.client = new HttpClient('bsce-custom-marketplace', [], {
            socketTimeout: this.timeout,
        });
    }

    /**
     * Get the appropriate server URL based on release tag
     */
    public getServerUrl(releaseTag?: 'release' | 'alpha' | 'beta'): string {
        return releaseTag === 'release' ? this.prodServerUrl : this.devServerUrl;
    }

    public getQueryServerUrl(releaseTag?: 'release' | 'alpha' | 'beta'): string {
        return releaseTag === 'release' ? this.prodQueryUrl : this.devQueryUrl;
    }

    public getUnpublishUrl(releaseTag?: 'release' | 'alpha' | 'beta'): string {
        return releaseTag === 'release' ? this.prodUnpublishUrl : this.devUnpublishUrl;
    }

    async publishExtensionWithPublisherSignature(
        form: FormData,
        tag: 'release' | 'alpha' | 'beta',
        pat: string
    ): Promise<axios.AxiosResponse<any, any>> {
        // const url = this.getServerUrl(tag);
        const url = this.getServerUrl(tag);

        const urlObj = new URL(url);
        if (tag !== 'release')
            urlObj.searchParams.set('tag', tag);
        console.log(`Publishing plugin to ${urlObj.toString()}`);
        const response = await axios.post(urlObj.toString(), form, {
            headers: {
                ...form.getHeaders(),
                'PLUGIN-STORE-TOKEN': pat
            }
        });

        // 根据 response 判断是否需要重试
        if (response.status === 200 && response.data?.msg === '操作成功') {
            console.log('✅ Unpublish successful:', {
                status: response.status,
                data: response.data, // Axios response body
            });
            return response;
        } else {
            throw new Error(`Publish failed with response: ${JSON.stringify(response.data.msg)}`);
        }
    }

    /**
     * Query a single plugin by ID and optional release tag (VSX compatible)
     */
    async queryPlugin(options: QueryOptions): Promise<CustomExtension | null> {
        const { id, tag = 'release', includeAllVersions = false } = options;

        if (!id) {
            throw new Error('plugin ID is required');
        }

        const serverUrl = this.getQueryServerUrl(tag);
        const [namespace, name] = id.split('.');

        // Use VSX-compatible API
        let url: string;
        if (includeAllVersions) {
            url = `${serverUrl}?extensionId=${namespace}.${name}?includeAllVersions=true`;
        } else {
            url = `${serverUrl}?extensionId=${namespace}.${name}`;
        }

        try {
            // console.log(`Querying plugin ${id} at ${url} with tag ${tag}`);
            const response = await this.makeRequest(url);

            if (response.message.statusCode && response.message.statusCode !== 200) {
                if (response.message.statusCode === 404) {
                    return null; // plugin not found
                }
                throw new Error(`Query failed with status ${response.message.statusCode}`);
            }

            const res = JSON.parse(await response.readBody());
            const data: CustomExtension | CustomExtension[] = res.data || [];

            // Handle both single plugin and array of extensions (for includeAllVersions)
            if (Array.isArray(data)) {
                return data.length > 0 ? data[0] : null; // Return latest version
            }

            return data;
        } catch (error) {
            throw new Error(`Failed to query plugin ${id}: ${error instanceof Error ? error.message : String(error)}`);
        }
    }

    /**
     * Search extensions by tags
     */
    async searchExtensions(options: SearchOptions): Promise<CustomExtension[]> {
        const { tag, releaseTag = 'stable' } = options;

        if (!tag) {
            throw new Error('Search tag is required');
        }

        const serverUrl = this.getServerUrl(releaseTag as 'release' | 'alpha' | 'beta');
        const url = `${serverUrl}/api/-/search`;
        const tagString = Array.isArray(tag) ? tag.join(',') : tag;
        const params = new URLSearchParams({ tag: tagString });

        if (releaseTag !== 'stable') {
            params.append('releaseTag', releaseTag);
        }

        const fullUrl = `${url}?${params.toString()}`;

        try {
            const response = await this.makeRequest(fullUrl);
            const data: ExtensionSearchResponse = JSON.parse(await response.readBody());

            if (response.message.statusCode !== 200) {
                throw new Error(`Search failed with status ${response.message.statusCode}`);
            }

            return data.extensions;
        } catch (error) {
            throw new Error(`Failed to search extensions with tags ${tagString}: ${error instanceof Error ? error.message : String(error)}`);
        }
    }

    /**
     * Get all versions of an plugin (like Theia does)
     */
    async getAllVersions(extensionId: string, releaseTag: 'release' | 'alpha' | 'beta' = 'release'): Promise<CustomExtension[]> {
        const serverUrl = this.getServerUrl(releaseTag);
        const [namespace, name] = extensionId.split('.');
        const url = `${serverUrl}/api/${namespace}/${name}?includeAllVersions=true`;

        try {
            const response = await this.makeRequest(url);

            if (response.message.statusCode && response.message.statusCode !== 200) {
                return [];
            }

            const data: CustomExtension[] = JSON.parse(await response.readBody());
            return Array.isArray(data) ? data : [data];
        } catch (error) {
            return [];
        }
    }

    /**
     * Get the latest version of an plugin for a specific release tag
     */
    async getLatestVersion(extensionId: string, releaseTag: 'release' | 'alpha' | 'beta' = 'release'): Promise<string | null> {
        const plugin = await this.queryPlugin({ id: extensionId, tag: releaseTag });
        return plugin ? plugin.latestVersion : null;
    }

    /**
     * Check if marketplace servers are healthy
     */
    async healthCheck(releaseTag: 'release' | 'alpha' | 'beta' = 'release'): Promise<boolean> {
        try {
            const serverUrl = this.getServerUrl(releaseTag);
            const response = await this.makeRequest(`${serverUrl}/health`);
            return response.message.statusCode === 200;
        } catch (error) {
            return false;
        }
    }

    /**
     * Make HTTP request with retry logic
     */
    private async makeRequest(url: string, attempt: number = 1): Promise<HttpClientResponse> {
        try {
            const response = await this.client.get(url);

            // If server error and we have retries left, try again
            if (response.message.statusCode && response.message.statusCode >= 500 && attempt < this.retryAttempts) {
                await this.delay(1000 * attempt); // Exponential backoff
                return this.makeRequest(url, attempt + 1);
            }

            return response;
        } catch (error) {
            if (attempt < this.retryAttempts) {
                await this.delay(1000 * attempt);
                return this.makeRequest(url, attempt + 1);
            }
            throw error;
        }
    }

    /**
     * Utility function for delays
     */
    private delay(ms: number): Promise<void> {
        return new Promise(resolve => setTimeout(resolve, ms));
    }

    /**
     * Parse plugin ID into publisher and name components
     */
    static parseExtensionId(extensionId: string): { publisher: string; name: string } {
        const parts = extensionId.split('.');
        if (parts.length !== 2) {
            throw new Error(`Invalid plugin ID format: ${extensionId}. Expected: publisher.name`);
        }
        return {
            publisher: parts[0],
            name: parts[1]
        };
    }

    /**
     * Format plugin ID from publisher and name
     */
    static formatExtensionId(publisher: string, name: string): string {
        return `${publisher}.${name}`;
    }

    async unpublishExtension(
        pluginId: string,
        version: string,
        tag: 'alpha' | 'beta' | 'release' = 'alpha',
        pat: string
    ): Promise<axios.AxiosResponse<any, any>> {

        const serverUrl = this.getUnpublishUrl(tag);
        const urlObj = new URL(serverUrl);
        if (tag !== 'release')
            urlObj.searchParams.set('tag', tag);
        else {
            urlObj.searchParams.set('extensionId', pluginId);
            urlObj.searchParams.set('version', version);
        }
        console.log(`Unpublishing plugin ${pluginId}@${version}} from ${urlObj.toString()}`);
        const response = await axios.delete(urlObj.toString(), {
            headers: {
                'PLUGIN-STORE-TOKEN': pat,
                'Content-Type': 'application/json'
            }
        });

        // 根据 response 判断是否需要重试
        if (response.status === 200 && response.data?.msg === '删除成功') {
            console.log('✅ Unpublish successful:', {
                status: response.status,
                data: response.data, // Axios response body
            });
            return response;
        } else {
            console.log('❌ Unpublish failed:', {
                status: response.status,
                data: response.data, // Axios response body
            });
            return response
        }
    }

}
