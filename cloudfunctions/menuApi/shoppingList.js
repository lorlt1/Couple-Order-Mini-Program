const { createHash, randomBytes } = require('node:crypto')

const COLLECTION = 'shoppingHouseholds'
const STORES = ['超市', '菜场', '饮品店', '其他']
const KINDS = ['buy', 'bring', 'need']
const STATUSES = ['pending', 'deferred', 'done']
const INVITE_DURATION = 24 * 60 * 60 * 1000

function listError(message, code) {
  return Object.assign(new Error(message), { code })
}

function hash(value) {
  return createHash('sha256').update(value).digest('hex').slice(0, 32)
}

async function getDocument(doc) {
  return (await doc.get()).data
}

// Keep shared display names independent of login names and WeChat identifiers.
function ensureMemberNames(room) {
  const names = room.memberNames || {}
  let next = room.nextMemberNumber || 1
  const taken = new Set(Object.values(names))
  for (const id of room.members) {
    if (names[id]) continue
    const prefix = !room.teamName || room.teamName === '家庭' ? '家人' : '成员'
    while (taken.has(prefix + next)) next += 1
    names[id] = prefix + next++
  }
  room.nextMemberNumber = next
  room.memberNames = names
}

function snapshot(room, memberId, includeHistory = false) {
  if (!room || !room.members.includes(memberId)) return null
  const owner = room.members[0] === memberId
  const activeInvite = owner && room.inviteUntil > Date.now()
  ensureMemberNames(room)
  return {
    teamName: room.teamName || '家庭',
    ...teamStyle(room),
    members: room.members.map(id => room.memberNames[id]),
    ...(room.personal ? { personal: true, templates: room.templates || [] } : {}),
    memberCount: room.members.length,
    myName: room.memberNames[memberId],
    listKey: hash(room._id || memberId),
    ...(includeHistory ? { archivedPurchases: (room.archivedPurchases || []).map(({ sticker, photoAuthor, completedBy, ...item }) => ({ ...item, hasSticker: Boolean(sticker) })) } : {}),
    photoFolder: memberId,
    owner,
    inviteCode: activeInvite ? room.inviteCode : '',
    inviteUntil: activeInvite ? room.inviteUntil : 0,
    preferences: room.preferences || [],
    items: room.items.map(({ id, name, kind, addedBy, brand, note, store, recipient, status, broughtBack, surprise, photo, sticker, updatedAt, claimedBy, buyerName, completedBy, thanks }) => ({
      kind: kind || 'buy', addedBy: addedBy || '',
      hasSticker: Boolean(sticker),
      thankCount: thanks?.length || 0, thanked: !!thanks?.includes(memberId), canThank: !room.personal && !!completedBy && completedBy !== memberId,
      surprise: Boolean(surprise),
      id, name, brand, note, store, status, broughtBack, updatedAt: updatedAt || 0, hasPhoto: Boolean(photo),
      recipient: recipient || '',
      buyerName: buyerName || '',
      claimName: room.memberNames[claimedBy] || '',
      claim: !claimedBy ? '' : claimedBy === memberId ? 'mine' : 'other'
    }))
  }
}

function teamTitle(value) {
  const name = String(value ?? '').trim()
  if (!name || name.length > 16 || /[\r\n]/.test(name)) throw listError('请填写 1 至 16 个字的团队名称', 'shopping-invalid-team')
  return name
}

function memberTeams(membership) {
  return membership?.teams || (membership?.roomId ? [{ roomId: membership.roomId, name: '家庭' }] : [])
}

async function setInvite(collection, roomId, room) {
  if (room.inviteCode) await collection.doc(`i_${hash(room.inviteCode)}`).remove()
  room.inviteCode = randomBytes(8).toString('hex').toUpperCase()
  room.inviteUntil = Date.now() + INVITE_DURATION
  await collection.doc(`i_${hash(room.inviteCode)}`).set({ data: { roomId } })
}

function purchaseHistory(room) {
  return [...room.items.filter(item => item.status === 'done'), ...(room.archivedPurchases || [])]
}

function findPurchase(room, event) {
  const purchase = room && purchaseHistory(room).find(item => item.id && item.id === event.itemId)
  if (!purchase || !room._id || hash(room._id) !== event.listKey || purchase.updatedAt !== event.updatedAt) {
    throw listError('购买记录已变化，请刷新后重试', 'shopping-stale-purchase')
  }
  return purchase
}

// Only current members can resolve sticker URLs. Never return the raw file paths.
function canDeletePhoto(item, room, memberId) {
  return room.personal || (item.photoAuthor || room.members[0]) === memberId
}

async function galleryUrls(cloud, records) {
  const files = new Map()
  // Resolve up to three batches in parallel while preserving purchase order.
  for (let start = 0; start < records.length; start += 150) {
    const requests = []
    for (let i = start; i < Math.min(records.length, start + 150); i += 50) {
      const fileList = records.slice(i, i + 50).map(item => item.sticker)
      requests.push(cloud.getTempFileURL({ fileList }))
    }
    for (const result of await Promise.all(requests)) {
      for (const file of result.fileList) files.set(file.fileID, file.tempFileURL || file.download_url)
    }
  }
  const gallery = []
  for (const { id, name, brand, sticker, updatedAt, canDelete } of records) {
    const imageUrl = files.get(sticker)
    if (imageUrl) gallery.push({ id, name, brand, updatedAt, imageUrl, canDelete, photoKey: hash(sticker) })
  }
  return gallery
}

function teamStyle(input) {
  return {
    icon: ['home', 'tent', 'plane', 'basket', 'heart', 'star'].includes(input.icon) ? input.icon : 'home',
    color: ['olive', 'gold', 'rose', 'blue'].includes(input.color) ? input.color : 'olive',
    eventDate: /^\d{4}-\d{2}-\d{2}$/.test(input.eventDate) ? input.eventDate : '',
    temporary: input.temporary === true,
    archived: input.archived === true
  }
}

// Look up every team from the caller's membership, never from client-supplied IDs.
async function teamOverview(collection, teams, memberId) {
  const result = []
  for (let i = 0; i < teams.length; i += 6) {
    const rooms = await Promise.all(teams.slice(i, i + 6).map(team => getDocument(collection.doc(team.roomId))))
    for (const room of rooms) {
      if (!room || room.personal || !room.members.includes(memberId)) continue
      const data = snapshot(room, memberId)
      const pending = data.items.filter(item => item.status === 'pending')
      const history = purchaseHistory(room)
      const recent = history.slice().sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 3)
      result.push({
        listKey: data.listKey, teamName: data.teamName, owner: data.owner, memberCount: data.memberCount,
        ...teamStyle(room), pending: pending.length, completed: history.length,
        preview: pending.slice(0, 4).map(item => item.name),
        claims: room.archived ? [] : pending.filter(item => item.claim === 'mine'),
        helped: history.filter(item => item.completedBy === memberId).map(item => item.updatedAt),
        recent: recent.map(({ name, kind, buyerName, recipient, surprise, note, updatedAt }) =>
          ({ name, kind, buyerName, recipient, surprise, note: surprise ? note : '', updatedAt }))
      })
    }
  }
  return result
}

function updateTemplates(room, event, memberId) {
  const templates = room.templates || []
  const id = String(event.templateId || '')
  if (!/^[a-z0-9-]{3,64}$/.test(id)) throw listError('模板编号无效', 'invalid-template')
  if (event.operation === 'startTemplate') {
    const template = templates.find(t => t.id === id)
    if (!template) throw listError('请重新选择模板', 'invalid-template')
    for (const name of template.items.slice().reverse()) {
      if (room.items.some(i => i.status === 'pending' && i.kind === 'bring' && i.name === name)) continue
      updateItems(room, { operation: 'add', itemId: 'pack-' + randomBytes(10).toString('hex'), item: { name, kind: 'bring' } }, memberId)
    }
    return
  }
  room.templates = templates.filter(t => t.id !== id)
  if (event.operation === 'removeTemplate') return
  const items = [...new Set((Array.isArray(event.items) ? event.items : []).map(s => String(s).trim().slice(0, 40)).filter(Boolean))]
  if (!items.length || items.length > 40 || room.templates.length >= 30) throw listError('每份模板可放 1 至 40 件物品，最多 30 份', 'invalid-template')
  room.templates.unshift({ id, name: teamTitle(event.name), items })
}

async function shoppingList(db, cloud, openid, event, personal = false) {
  if (!openid) throw listError('请在微信小程序中使用共享清单', 'invalid-openid')
  const memberId = hash(openid)
  const operation = event.operation
  if (operation === 'sticker') throw listError('请更新小程序后再保存照片', 'shopping-not-ready')
  if (operation === 'stickerFolder') return memberId
  if (personal && !['get','add','edit','remove','move','status','purchasePhoto','deletePurchasePhoto','photo','savePreference','removePreference','saveTemplate','removeTemplate','startTemplate'].includes(operation)) {
    throw listError('私人空间不支持此操作', 'permission-denied')
  }
  const readOnly = ['get', 'photo', 'overview'].includes(operation)
  let newSticker
  let gallery = []
  let discarded = []
  let teams
  function resultFor(room) {
    const result = snapshot(room, memberId, event.includeHistory === true)
    if (result) result.teams = teams.map(team => ({ listKey: hash(team.roomId), name: team.name }))
    if (result && event.withStickers === true) {
      result.gallery = []
      gallery = purchaseHistory(room).filter(item => item.sticker)
        .map(item => ({ ...item, canDelete: !room.archived && canDeletePhoto(item, room, memberId) }))
        .sort((a, b) => b.updatedAt - a.updatedAt)
    }
    return result
  }

  async function perform(collection) {
    const memberDoc = collection.doc(`m_${memberId}`)
    const membership = personal ? { roomId: 'p_' + memberId } : await getDocument(memberDoc)
    // Legacy memberships contain only roomId. Upgrade on the next membership change.
    teams = memberTeams(membership)
    if (operation === 'overview') return teamOverview(collection, teams, memberId)
    const active = membership?.roomId
    const target = event.listKey && teams.find(team => hash(team.roomId) === event.listKey)
    if (event.listKey && !target) throw listError('你已不在这个团队中，请刷新', 'shopping-team-missing')
    if (operation === 'switch' && !target) throw listError('请选择团队', 'shopping-team-missing')
    if (teams.length > 1 && !target && !['get', 'create', 'join'].includes(operation)) {
      throw listError('请在新版清单中选择团队', 'shopping-team-required')
    }
    let roomId = target?.roomId || active
    const saveTeams = async selected => {
      if (!teams.length) return memberDoc.remove()
      await memberDoc.set({ data: { roomId: selected, teams } })
    }
    let roomDoc = roomId ? collection.doc(roomId) : null
    let room = roomDoc ? await getDocument(roomDoc) : null
    if (personal && !room) {
      room = { _id: roomId, personal: true, teamName: '仅自己可见', members: [memberId], memberNames: { [memberId]: '我' }, items: [] }
    }
    if (room && (!room.members.includes(memberId) || Boolean(room.personal) !== personal)) room = null
    if (room?.archived && !['get','switch','photo','archive','leave','create','join'].includes(operation)) {
      throw listError('此团队已归档，恢复后可以继续编辑', 'team-archived')
    }

    if (operation === 'get') return resultFor(room)
    if (operation === 'switch') {
      if (!room) throw listError('团队不存在或已退出', 'shopping-team-missing')
      await saveTeams(roomId)
      return resultFor(room)
    }
    if (operation === 'deletePurchasePhoto') {
      const purchase = findPurchase(room, event)
      if (!purchase.sticker || hash(purchase.sticker) !== event.photoKey) {
        throw listError('照片已变化，请刷新后重试', 'shopping-stale-purchase')
      }
      if (!canDeletePhoto(purchase, room, memberId)) throw listError('无权删除这张照片', 'permission-denied')
      const fileID = purchase.sticker
      delete purchase.sticker
      delete purchase.photoAuthor
      discarded = purchaseHistory(room).some(item => item.sticker === fileID) ? [] : [fileID]
      const { _id, ...data } = room
      await roomDoc.set({ data })
      return true
    }
    if (operation === 'purchasePhoto') {
      const purchase = findPurchase(room, event)
      if (purchase.sticker) throw listError('这条记录已有照片', 'shopping-has-sticker')
      if (!newSticker) return
      purchase.sticker = newSticker
      purchase.photoAuthor = memberId
      const { _id, ...data } = room
      await roomDoc.set({ data })
      return true
    }
    const before = room && !['create', 'join'].includes(operation) ? purchaseHistory(room).map(item => item.sticker).filter(Boolean) : []
    if (operation === 'photo') {
      const fileId = room?.items.find(item => item.id === event.itemId)?.photo
      if (!fileId) throw listError('这件商品没有照片', 'shopping-no-photo')
      const result = await cloud.getTempFileURL({ fileList: [fileId] })
      const file = result.fileList?.[0]
      const url = file?.tempFileURL || file?.download_url
      if (!url) throw listError('照片暂时无法打开', 'shopping-photo-unavailable')
      return url
    }

    if (operation === 'create' || operation === 'join') {
      if (operation === 'create') {
        if (room && event.teamName === undefined) return resultFor(room)
        const name = teamTitle(event.teamName ?? '家庭')
        if (teams.some(team => team.name === name)) throw listError('已有同名团队，请换个名字', 'shopping-duplicate-team')
        roomId = `r_${randomBytes(16).toString('hex')}`
        room = { _id: roomId, teamName: name, ...teamStyle(event), archived: false, members: [memberId], items: [], inviteCode: '', inviteUntil: 0 }
        roomDoc = collection.doc(roomId)
        await setInvite(collection, roomId, room)
      } else {
        const code = String(event.code || '').replace(/[\s-]/g, '').toUpperCase()
        if (!/^[A-F0-9]{16}$/.test(code)) {
          throw listError('请输入 16 位邀请码', 'shopping-invite-invalid')
        }
        const invite = await getDocument(collection.doc(`i_${hash(code)}`))
        roomId = invite?.roomId
        roomDoc = roomId ? collection.doc(roomId) : null
        room = roomDoc ? await getDocument(roomDoc) : null
        if (!room || room.personal || room.archived || room.inviteCode !== code || room.inviteUntil <= Date.now()) {
          throw listError('邀请码无效或已过期，请向清单创建者获取新码', 'shopping-invite-expired')
        }
        if (room.members.includes(memberId)) throw listError('你已加入这个团队，可以直接切换', 'shopping-already-joined')
        if (room.members.length >= 12) throw listError('清单已满 12 人', 'shopping-room-full')
        room.members.push(memberId)
      }
      teams.push({ roomId, name: room.teamName || '家庭' })
      await saveTeams(roomId)
      ensureMemberNames(room)
    } else {
      if (!room) throw listError('请先创建或加入清单', 'shopping-no-room')
      ensureMemberNames(room)
      if (personal && ['saveTemplate','removeTemplate','startTemplate'].includes(operation)) {
        updateTemplates(room, event, memberId)
      } else if (operation === 'archive' || operation === 'style') {
        if (room.members[0] !== memberId) throw listError('仅创建者可以更改团队设置', 'permission-denied')
        if (operation === 'archive') room.archived = event.archived === true
        else Object.assign(room, teamStyle({ ...event, archived: false }))
      } else if (operation === 'renameTeam') {
        if (room.members[0] !== memberId) throw listError('仅创建者可以修改团队名称', 'shopping-not-owner')
        const name = teamTitle(event.teamName)
        if (teams.some(team => team.roomId !== roomId && team.name === name)) throw listError('已有同名团队，请换个名字', 'shopping-duplicate-team')
        room.teamName = name
        // Update the name in each member's selector without changing their active team.
        for (const id of room.members) {
          const doc = collection.doc('m_' + id)
          const account = id === memberId ? membership : await getDocument(doc)
          const entries = memberTeams(account)
          const entry = entries.find(team => team.roomId === roomId)
          if (!entry) continue
          entry.name = name
          await doc.set({ data: { roomId: account.roomId, teams: entries } })
          if (id === memberId) teams = entries
        }
      } else if (operation === 'setName') {
        const name = String(event.name || '').trim()
        if (!name || name.length > 12 || /[\r\n]/.test(name)) throw listError('请填写 1 至 12 个字的团队称呼', 'shopping-invalid-name')
        if (room.members.some(id => id !== memberId && room.memberNames[id] === name)) {
          throw listError('其他成员已用了这个称呼，请换一个', 'shopping-name-taken')
        }
        room.memberNames[memberId] = name
      } else if (operation === 'invite') {
        if (room.members[0] !== memberId) throw listError('只有清单创建者可以更新邀请码', 'permission-denied')
        await setInvite(collection, roomId, room)
      } else if (operation === 'leave') {
        if (room.members[0] === memberId) {
          if (room.inviteCode) await collection.doc(`i_${hash(room.inviteCode)}`).remove()
          room.inviteCode = ''
          room.inviteUntil = 0
        }
        teams = teams.filter(team => team.roomId !== roomId)
        const nextId = active === roomId ? teams[0]?.roomId : active
        const next = nextId ? await getDocument(collection.doc(nextId)) : null
        await saveTeams(nextId)
        room.members = room.members.filter(id => id !== memberId)
        delete room.memberNames[memberId]
        for (const item of room.items) {
          if (item.claimedBy === memberId) delete item.claimedBy
        }
        if (!room.members.length) {
          discarded = before
          await roomDoc.remove()
        } else {
          const { _id, ...data } = room
          await roomDoc.set({ data })
        }
        return resultFor(next)
      } else if (operation === 'savePreference' || operation === 'removePreference') {
        updatePreferences(room, event)
      } else {
        updateItems(room, event, memberId)
      }
    }

    if (before.length) {
      const kept = new Set(purchaseHistory(room).map(item => item.sticker))
      discarded = before.filter(fileID => !kept.has(fileID))
    }
    const { _id, ...data } = room
    await roomDoc.set({ data })
    return resultFor(room)
  }

  // Keep image processing outside the transaction. Re-check membership and
  // the purchase timestamp on commit in case it was undone while processing.
  if (operation === 'purchasePhoto') {
    const fileID = String(event.fileID || '')
    if (!new RegExp('^cloud://[a-zA-Z0-9._-]+/sticker-inputs/' + memberId + '/[a-z0-9-]+[.](jpg|jpeg|png|webp)$').test(fileID)) {
      throw listError('照片路径无效，请重新选择', 'shopping-invalid-photo')
    }
    try {
      await perform(db.collection(COLLECTION))
      const { fileContent } = await cloud.downloadFile({ fileID })
      if (!fileContent?.length || fileContent.length > 8 * 1024 * 1024) throw listError('请选择 8 MB 以内的照片', 'invalid-image')
      const ext = fileContent[0] === 0xff && fileContent[1] === 0xd8 && fileContent[2] === 0xff ? 'jpg'
        : fileContent.subarray(0, 8).toString('hex') === '89504e470d0a1a0a' ? 'png'
        : fileContent.toString('ascii', 0, 4) === 'RIFF' && fileContent.toString('ascii', 8, 12) === 'WEBP' ? 'webp' : ''
      if (!ext) throw listError('请选择 JPG、PNG 或 WebP 照片', 'cover-decode-failed')
      const uploaded = await cloud.uploadFile({
        cloudPath: 'shopping-stickers/' + randomBytes(20).toString('hex') + '.' + ext, fileContent
      })
      newSticker = uploaded.fileID
      if (!newSticker) throw listError('照片上传失败', 'purchase-upload-failed')
    } finally {
      await cloud.deleteFile({ fileList: [fileID] }).catch(() => console.warn('Sticker input cleanup failed'))
    }
  }

  const run = () => readOnly
    ? perform(db.collection(COLLECTION))
    : db.runTransaction(transaction => perform(transaction.collection(COLLECTION)))

  try {
    const result = await run()
    if (discarded.length) {
      // Only clean up after the transaction commits, never on a retry.
      await cloud.deleteFile({ fileList: discarded }).catch(() => console.warn('Sticker cleanup failed'))
    }
    if (result && gallery.length) {
      try {
        result.gallery = await galleryUrls(cloud, gallery)
        if (result.gallery.length !== gallery.length) result.galleryUnavailable = true
      } catch {
        result.galleryUnavailable = true
      }
    }
    return result
  } catch (error) {
    if (newSticker) {
      await cloud.deleteFile({ fileList: [newSticker] }).catch(() => {})
      throw error
    }
    if (Number(error.errCode) !== -502005 && !/DATABASE_COLLECTION_NOT_EXIST|collection .*does not exist/i.test(error.message)) {
      throw error
    }
    try {
      await db.createCollection(COLLECTION)
    } catch (creationError) {
      // A concurrent first visit can finish creating the collection first.
      if (!/already exist|DATABASE_COLLECTION_EXIST/i.test(creationError.message)) {
        console.warn('Shopping collection creation failed', creationError.errCode)
        throw listError('共享清单暂时无法初始化', 'shopping-not-ready')
      }
    }
    return run()
  }
}

function updatePreferences(room, event) {
  const id = String(event.preferenceId || '')
  if (!/^[a-z0-9-]{12,64}$/.test(id)) throw listError('偏好编号无效', 'shopping-invalid-preference')
  const preferences = room.preferences || []
  const index = preferences.findIndex(entry => entry.id === id)
  if (event.operation === 'removePreference') {
    if (index >= 0) preferences.splice(index, 1)
    return
  }
  const details = productFields(event.item)
  if (!details.recipient) throw listError('请填写偏好称呼', 'shopping-name-required')
  if (index < 0 && preferences.length >= 50) throw listError('请先整理已有的 50 条偏好', 'shopping-preferences-full')
  if (index >= 0) preferences.splice(index, 1)
  preferences.unshift({ id, ...details })
  room.preferences = preferences
}

function updateItems(room, event, memberId) {
  const operation = event.operation
  const id = String(event.itemId || '')
  const index = room.items.findIndex(item => item.id === id)

  if (operation === 'add' || operation === 'surprise') {
    if (!/^[a-z0-9-]{12,64}$/.test(id)) throw listError('请重新添加这件商品', 'shopping-invalid-item')
    if (index !== -1 || room.archivedPurchases?.some(item => item.id === id)) return
    if (operation === 'surprise') {
      if (event.forMember && !room.members.some(id => room.memberNames[id] === event.item?.recipient)) throw listError('请重新选择成员', 'shopping-member-missing')
      room.items.unshift({ ...productFields(event.item), kind: 'buy', id, status: 'pending' })
      updateItems(room, { operation: 'status', itemId: id, status: 'done', broughtBack: true }, memberId)
      room.items.find(item => item.id === id).surprise = true
      return
    }
    if (room.items.filter(item => item.status !== 'done').length >= 100) {
      throw listError('待办已满 100 项，完成几项后可继续添加', 'shopping-list-full')
    }
    const source = room.items.find(item => item.id === event.sourceId)
    room.items.unshift({ ...itemDetails(event.item, memberId, source?.photo), addedBy: room.memberNames[memberId], id, status: 'pending', broughtBack: false })
    return
  }
  if (index < 0) throw listError('这件商品已被移除，请刷新清单', 'shopping-item-missing')
  const item = room.items[index]
  if (item.claimedBy && item.claimedBy !== memberId) {
    throw listError('其他成员已认领，等对方放回后再操作', 'shopping-claimed')
  }
  if (operation === 'thank') {
    if (room.personal || item.status !== 'done' || !item.completedBy || item.completedBy === memberId || event.updatedAt !== item.updatedAt) throw listError('这条完成记录已经改变', 'shopping-stale-purchase')
    item.thanks = (item.thanks || []).filter(id => id !== memberId && room.members.includes(id))
    if (event.enabled === true) item.thanks.push(memberId)
    return
  }
  if (operation === 'move') {
    if (item.status !== 'pending' || !KINDS.includes(event.kind)) throw listError('请选择待办事项和清单类型', 'shopping-not-pending')
    item.kind = event.kind
    item.store = ''
    return
  }
  if (operation === 'claim' || operation === 'release') {
    if (item.status !== 'pending') throw listError('商品已不在待买清单中', 'shopping-not-pending')
    if (operation === 'claim') item.claimedBy = memberId
    else delete item.claimedBy
    return
  }
  if (operation === 'status' && STATUSES.includes(event.status)) {
    if (event.fromClaims && item.claimedBy !== memberId && item.status !== 'done') throw listError('认领已变化，请刷新', 'shopping-claimed')
    // A delayed second tap must not replace the buyer or the purchase time.
    if (item.status === event.status) return
    if (item.status === 'done' && event.status !== 'done' && room.items.filter(entry => entry.status !== 'done').length >= 100) {
      throw listError('待办已满 100 项，完成几项后可恢复', 'shopping-list-full')
    }
    if (event.undoAt && (item.status !== 'done' || item.updatedAt !== event.undoAt || item.completedBy !== memberId || item.sticker)) throw listError('完成记录已更新，请刷新', 'shopping-stale-purchase')
    item.status = event.status
    if (item.status === 'done') {
      item.buyerName = room.memberNames[memberId]
      item.completedBy = memberId
    } else {
      delete item.thanks
      delete item.completedBy
      delete item.buyerName
      delete item.sticker
      delete item.photoAuthor
      delete item.surprise
    }
    if (event.undoAt && event.fromClaims) item.claimedBy = memberId
    if (item.status !== 'pending') delete item.claimedBy
    item.broughtBack = event.status === 'done' && event.broughtBack === true
    item.updatedAt = Date.now()
    const oldItems = room.items.filter(entry => entry.status === 'done')
      .sort((a, b) => b.updatedAt - a.updatedAt).slice(30)
    if (oldItems.length) {
      // Keep the active list short without dropping purchases from this month's calendar.
      const cutoff = Date.now() - 35 * 86400000
      const archived = oldItems.map(entry => ({
        id: entry.id, kind: entry.kind || 'buy', name: entry.name, brand: entry.brand || '', buyerName: entry.buyerName || '', updatedAt: entry.updatedAt,
        thankCount:entry.thanks?.length || 0, completedBy: entry.completedBy || '', note: entry.surprise ? entry.note || '' : '', recipient: entry.recipient || '', surprise: Boolean(entry.surprise), sticker: entry.sticker || '', photoAuthor: entry.photoAuthor || ''
      }))
      // Retain the latest 60 older photo memories beyond the calendar window.
      let olderPhotos = 0
      room.archivedPurchases = [...(room.archivedPurchases || []), ...archived]
        .sort((a, b) => b.updatedAt - a.updatedAt)
        .filter(entry => entry.updatedAt >= cutoff || (entry.sticker && ++olderPhotos <= 60))
      room.items = room.items.filter(entry => !oldItems.includes(entry))
    }
  } else if (operation === 'edit') {
    Object.assign(item, itemDetails({ ...event.item, kind: item.kind || 'buy' }, memberId, item.photo))
  } else if (operation === 'remove') {
    room.items.splice(index, 1)
  } else {
    throw listError('不支持的清单操作', 'shopping-invalid-operation')
  }
}

function productFields(item = {}) {
  const name = String(item.name || '').trim().slice(0, 40)
  if (!name) throw listError('请输入物品名称', 'shopping-name-required')
  return {
    name,
    kind: KINDS.includes(item.kind) ? item.kind : 'buy',
    recipient: String(item.recipient || '').trim().slice(0, 12),
    brand: String(item.brand || '').trim().slice(0, 20),
    note: String(item.note || '').trim().slice(0, 70),
    store: (!item.kind || item.kind === 'buy') && STORES.includes(item.store) ? item.store : ''
  }
}

function itemDetails(item = {}, memberId, oldPhoto = '') {
  const photo = item.photo === undefined ? oldPhoto : String(item.photo || '').trim()
  // A member may attach only files uploaded under their own shopping photo prefix.
  if (photo && photo !== oldPhoto && !new RegExp(`^cloud://[^/]+/shopping-photos/${memberId}/[a-z0-9.-]+$`).test(photo)) {
    throw listError('照片路径无效，请重新选择', 'shopping-invalid-photo')
  }
  return { ...productFields(item), photo }
}

module.exports = { shoppingList }
