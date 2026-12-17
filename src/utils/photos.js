// Keep cancellation, a missing privacy declaration and device permissions distinct.
// Never log the photo, its path or the user's account.
export function photoFailure(error, source) {
  const msg = String(error?.errMsg || error?.message || '')
  const code = Number(error?.errno ?? error?.errCode)
  if (/cancel|取消/i.test(msg)) return
  const label = { camera:'相机', album:'相册', avatar:'微信头像' }[source] || '照片选择器'
  const suffix = code ? '（' + code + '）' : ''
  let content, open
  if (code === 112 || /not declared|未声明|未配置隐私/i.test(msg)) {
    content = '小程序还没有在隐私保护指引中声明' + (source === 'avatar' ? '头像、昵称' : '所选照片或视频') + '的用途。请联系开发者补充声明。'
  } else if (/privacy|隐私/i.test(msg)) {
    content = '使用此功能需要先同意小程序隐私保护指引。可重新点击后查看并决定是否同意。'
  } else if (/system permission|system auth|system deny|系统权限/i.test(msg)) {
    content = '请在手机设置中允许微信访问' + (source === 'camera' ? '相机' : '照片') + '，再返回重试。'
    if (wx.openAppAuthorizeSetting) open = options => wx.openAppAuthorizeSetting(options)
  } else if (/auth deny|auth denied|authorize:fail|permission denied|权限/i.test(msg)) {
    content = '请检查小程序的授权设置。如果没有对应选项，请检查手机设置中微信的相机或照片权限。'
    if (wx.openSetting) open = options => wx.openSetting(options)
  } else {
    content = source === 'avatar' ? '请重新选择微信头像，或使用相册中的照片。' : '请重试或换一种选图方式。'
  }
  uni.showModal({
    title: label + '未能打开' + suffix, content,
    confirmText: open ? '去设置' : '知道了', showCancel: !!open,
    success: ({confirm}) => {
      if (confirm && open) open({ fail: () => uni.showToast({title:'请手动打开设置',icon:'none'}) })
    }
  })
}

export async function authorizePhotos(source) {
  if (!wx.requirePrivacyAuthorize) return true
  try {
    await new Promise((success, fail) => wx.requirePrivacyAuthorize({success, fail}))
    return true
  } catch (error) {
    photoFailure(error, source)
    return false
  }
}

export async function choosePhotos(source, count = 1) {
  if (!await authorizePhotos(source)) return []
  try {
    const result = await new Promise((success, fail) => {
      const options = { count, sizeType:['compressed'], sourceType:source ? [source] : ['album','camera'], success, fail }
      if (wx.chooseMedia) wx.chooseMedia({...options, mediaType:['image']})
      else uni.chooseImage(options)
    })
    const paths = result.tempFilePaths || (result.tempFiles || []).map(file => file.tempFilePath)
    if (!paths[0]) throw new Error('missing image')
    return paths.filter(Boolean)
  } catch (error) {
    photoFailure(error, source)
    return []
  }
}
