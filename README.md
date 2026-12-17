# Corn’s Menu

**一款把个人待办、团队分工和生活照片放在一起的微信小程序。**

准备周末野餐时，你可以把防晒霜放进私人清单，把水果和饮料放进团队清单。朋友们各自认领要买的东西，首页会汇总你的私人待办和你认领的任务。买完拍张照，就能在生活记录里回看。

<p align="center">
  <img src="src/static/miniatures/phone.png" width="100" alt="手机">
  <img src="src/static/miniatures/americano.png" width="100" alt="冰美式">
  <img src="src/static/miniatures/headphones.png" width="100" alt="耳机">
  <img src="src/static/miniatures/strawberry.png" width="100" alt="草莓">
</p>

## 主要功能

| 模块 | 能做什么 |
| --- | --- |
| 个人清单 | 按「我需要」「我要带」「我要买」分类，支持置顶、拖动排序、重复待办和出门模板 |
| 团队协作 | 创建多个团队，通过微信邀请加入，认领、转类、完成事项，按团队查看记录 |
| 物品库 | 按名称匹配本地贴纸，拍照识别单品，批量导入菜单，选择原图或手动抠图作为封面 |
| 专属偏好 | 记录喜欢的品牌、口味、规格和购买地点，直接在弹窗中编辑或一键加入清单 |
| 生活记录 | 按日期回顾完成情况和月度购买统计，在贴纸册中预览、管理照片 |

购买后补拍会保留完整画面。删除照片会保留购买记录，之后可以重新补拍。微信服务通知目前仅支持预览。

## 技术实现

前端使用 **Vue 3、uni-app 和 Vite**，后端使用 **Node.js、微信云函数、云数据库和云存储**。

- **数据隔离**　云函数根据微信身份确定用户。私人清单使用独立文档，团队读写会校验成员关系和目标团队。
- **批量入库**　将逐条提交改为批量写入。导入 20 件商品的模拟测试中，云函数调用、数据库写入和本地缓存写入均由 20 次降至 1 次。这个数字只统计确认入库阶段，不含图片上传与识别。
- **读取缓存**　合并相同的并发读取，按团队区分缓存。写入、切换团队或退出登录时清理相关缓存，避免旧请求覆盖新数据。
- **图片处理**　输入名称时在本地匹配贴纸。单品识别和菜单导入通过云函数调用视觉模型。物品库仅在主动选择抠图时处理背景。

## 本地运行

准备 Node.js、npm、微信开发者工具，以及已开通云开发的小程序账号。

1. 克隆项目并安装依赖。

   ```bash
   git clone https://github.com/lorlt1/Couple-Order-Mini-Program.git
   cd Couple-Order-Mini-Program
   npm ci
   npm ci --prefix cloudfunctions/menuApi
   ```

2. 在 `project.config.json` 中填写自己的小程序 AppID，在 [src/config/cloud.js](src/config/cloud.js) 中设置自己的云环境 ID。使用 CloudBase CLI 时同步核对 `cloudbaserc.json` 中的目标环境。
3. 在项目根目录运行 `npm run build:mp-weixin`。用微信开发者工具导入**项目根目录**，工具会从 `dist/build/mp-weixin` 加载前端。
4. 按 [云开发配置指南](CLOUD_SETUP.md) 配置数据库、存储权限和隐私声明。右键 `cloudfunctions/menuApi`，选择「上传并部署：云端安装依赖」，然后编译预览。

修改前端时可运行 `npm run dev:mp-weixin` 监听变化，开发产物位于 `dist/dev/mp-weixin`。默认项目配置指向构建目录，使用默认配置时请重新运行构建命令。

**可选服务**　识图使用云函数环境变量 `VISION_API_KEY`、`VISION_BASE_URL` 和 `VISION_MODEL`。如需接入 remove.bg，可在云端配置 `REMOVE_BG_API_KEY`。请勿把真实密钥写入前端或提交到仓库。第三方服务及云资源可能产生费用。

## 代码导览

| 路径 | 内容 |
| --- | --- |
| [src/pages](src/pages) | 首页、个人清单、团队、物品库、生活记录和个人设置 |
| [src/components](src/components) | 贴纸册、偏好编辑、照片选择和底部导航 |
| [src/utils](src/utils) | 微信登录、云函数调用、缓存、贴纸匹配和重复待办 |
| [cloudfunctions/menuApi](cloudfunctions/menuApi) | 业务入口、成员权限、清单事务、识图和封面处理 |
| [tests](tests) | 页面逻辑、权限隔离、照片管理及性能测试 |

## 测试

在项目根目录使用 PowerShell 运行全部测试，任一脚本失败时停止。

```powershell
Get-ChildItem tests -Filter '*.cjs' | ForEach-Object {
    node $_.FullName
    if ($LASTEXITCODE -ne 0) { throw $_.Name }
}
```

单独运行 [工作负载测试](tests/workloads.cjs) 可复测批量入库、清单计算、贴纸匹配和团队重复读取。测试模拟网络和数据库延迟。真机渲染、相机授权和多人同步还需在微信环境中验证。
