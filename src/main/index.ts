import { app } from 'electron'
import { notifySecondInstance } from './instanceGate'

// 必须在 ready 之前设置，任务栏图钉才能和这个进程对上。
// 与 electron-builder.yml 的 appId 保持一致。
if (process.platform === 'win32') {
  app.setAppUserModelId('com.commandhub.desktop')
}

const smoke = process.argv.includes('--smoke')
const allowMulti = process.env['COMMANDHUB_ALLOW_MULTI'] === '1' || smoke

if (process.env['COMMANDHUB_USER_DATA']) {
  app.setPath('userData', process.env['COMMANDHUB_USER_DATA'])
}

const gotLock = allowMulti ? true : app.requestSingleInstanceLock()
if (!gotLock) {
  app.quit()
} else {
  app.on('second-instance', () => {
    notifySecondInstance()
  })
  // 动态导入是故意的：runtime 会静态加载 better-sqlite3 和 node-pty。
  // 若写在文件顶部，第二次启动会在单实例锁失败之前就把原生模块加载完。
  void import('./runtime')
}
