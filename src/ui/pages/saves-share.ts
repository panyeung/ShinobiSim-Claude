import { MAX_FILE, MAX_TEXT } from '../../store/portable';

/** 导出与导入的上限说明，和存储层的常量同源。 */
export const shareLimitText = `压缩后的世界文件不超过 ${MAX_FILE / 1024 / 1024} MiB，解压后不超过 ${MAX_TEXT / 1024 / 1024} MiB。`;
