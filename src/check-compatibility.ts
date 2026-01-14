import { checkCompatibility as checkApiCompatibility, CompatibilityCheckResult } from './compatibility';
import { log } from './util';

export interface CheckCompatibilityOptions {
	currentIdeApiPath: string;
	pluginApiManifestPath?: string;
	pluginApiUsagePath?: string;
	json?: boolean;
}

/**
 * 检查插件与IDE的API兼容性
 */
export async function checkCompatibility(options: CheckCompatibilityOptions): Promise<void> {
	const { currentIdeApiPath, pluginApiManifestPath, pluginApiUsagePath, json } = options;

	try {
		const result: CompatibilityCheckResult = await checkApiCompatibility({
			currentIdeApiPath,
			pluginApiManifestPath,
			pluginApiUsagePath
		});

		if (json) {
			console.log(JSON.stringify(result, null, 2));
		} else {
			displayResult(result);
		}

		// 如果不兼容，退出码设置为1
		if (!result.compatible) {
			process.exit(1);
		}
	} catch (error) {
		log.error(`兼容性检查失败: ${error instanceof Error ? error.message : String(error)}`);
		process.exit(1);
	}
}

/**
 * 显示兼容性检查结果
 */
function displayResult(result: CompatibilityCheckResult): void {
	console.log('\n=== 插件API兼容性检查结果 ===\n');

	if (result.pluginApiVersion) {
		console.log(`插件API版本: ${result.pluginApiVersion}`);
	}
	if (result.currentIdeApiVersion) {
		console.log(`当前IDE API版本: ${result.currentIdeApiVersion}`);
	}
	console.log('');

	if (result.compatible) {
		log.info('✓ 兼容性检查通过');
		console.log('\n插件与当前IDE的API系统完全兼容。\n');
	} else {
		log.error('✗ 兼容性检查失败');
		console.log('\n发现以下不兼容问题:\n');

		if (result.errors && result.errors.length > 0) {
			result.errors.forEach((error, index) => {
				console.log(`${index + 1}. ${error}`);
				console.log('');
			});
		}

		console.log('建议: 请更新插件代码以适配当前IDE的API版本，或使用匹配的IDE版本。\n');
	}
}
