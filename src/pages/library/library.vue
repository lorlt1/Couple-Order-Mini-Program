<template>
  <view class="page">
    <view class="top-bar">
      <view class="home-mini" @click="goHome">‹ 首页</view>
      <view>
        <text class="store-label">Corn's Menu</text>
        <text class="top-title">我的物品库</text>
        <text class="top-subtitle">收藏常用物品，点开就能加入私人清单。</text>
      </view>
    </view>

    <view class="search-bar">
      <text class="search-icon">⌕</text>
      <input
        class="search-input"
        v-model="search"
        placeholder="搜索物品名称"
        placeholder-class="placeholder"
        maxlength="20"
      />
      <text class="clear-search" v-if="search" @click="clearSearch">×</text>
    </view>

    <scroll-view class="tabs" scroll-x :show-scrollbar="false">
      <view class="tab-item" :class="{ active:activeTab===-1 }" @tap="activeTab=-1">全部</view>
      <view class="tab-item" :class="{ active:activeTab===5 }" @tap="activeTab=5">常用物品</view>
      <view class="tab-item" :class="{ active:activeTab===-2 }" @tap="activeTab=-2">喜欢的</view>
      <view class="tab-item" @tap="showAlbum=true">我的贴纸</view>
      <view
        v-for="(tab, index) in categories.slice(0,5)"
        :key="tab"
        class="tab-item"
        :class="{ active: activeTab === index }"
        @click="activeTab = index"
      >
        <text>{{ tab }}</text>
      </view>
    </scroll-view>

    <view class="product-list">
      <view class="product-grid" v-if="filteredList.length">
        <view
          class="product-card"
          v-for="product in filteredList"
          :key="product.id"
          :class="{ flipping: flippingProductId === product.id }"
          @tap="showDetail(product)"
        >
          <view class="display-stage">
            <image lazy-load class="product-image"
              :src="product.imageUrl && failedImages[product.id] !== product.imageUrl ? product.imageUrl : defaultSticker(product.name)"
              mode="aspectFit" @error="imageFailed(product)" />
          </view>
          <text class="product-name">{{ product.name }}</text>
        </view>
      </view>

      <view class="empty-state" v-else-if="searchKeyword">
        <view class="empty-icon">⌕</view>
        <text class="empty-title">没有找到物品</text>
        <text class="empty-desc">换个关键词，或者清空搜索看看。</text>
        <view class="empty-add-btn" @tap="clearSearch">清空搜索</view>
      </view>

      <view class="empty-state" v-else-if="activeTab === -2">
        <view class="empty-icon">♡</view>
        <text class="empty-title">还没有喜欢的物品</text>
        <text class="empty-desc">在物品详情点「喜欢」，就能在这台设备上快速找到。</text>
        <view class="empty-add-btn" @tap="activeTab=-1">查看全部</view>
      </view>
      <view class="empty-state" v-else>
        <view class="empty-icon">+</view>
        <text class="empty-title">这个分类还没有物品</text>
        <text class="empty-desc">点击右下角按钮，添加第一件物品。</text>
      </view>
    </view>

    <view class="floating-add" @click="openAddModal">+</view>

    <block v-if="showAddModal">
    <view class="add-overlay show" @tap="closeAddModal">
      <view class="add-modal" @tap.stop>
        <view class="add-modal-header">
          <view>
            <text class="add-modal-title">{{ editingProductId ? '编辑物品' : '添加物品' }}</text>
            <text class="add-modal-sub">{{ editingProductId ? '把信息改准确一点。' : '输入名称自动配图，也可以拍照识别。' }}</text>
          </view>
          <text class="add-modal-close" @tap="closeAddModal">×</text>
        </view>

        <view class="add-form">
          <view class="cover-panel">
            <view class="cover-preview" @tap="chooseProductImage">
              <image class="product-image" :src="addImageUrl || defaultSticker(addName)" mode="aspectFit" />
            </view>
            <view class="cover-tools">
              <view class="cover-heading">
                <text>物品封面</text>
                <text class="photo-link" @tap="chooseProductImage">{{ originalPhoto ? '换照片' : '选照片' }}</text>
              </view>
              <view class="cover-options">
                <text :class="{ picked: !addImageUrl }" @tap="selectCover('auto')">推荐贴纸</text>
                <text :class="{ picked: !!addImageUrl && addImageUrl === originalPhoto }" @tap="selectCover('original')">原图</text>
                <text :class="{ picked: !!addImageUrl && addImageUrl === cutoutPhoto }" @tap="selectCover('cutout')">{{ cutting ? '处理中' : '抠图' }}</text>
              </view>
            </view>
          </view>
          <view class="scan-row">
            <view @tap="chooseAndRecognizeAny(false)">{{ isRecognizing ? '识别中…' : '拍照 / 识别单品' }}</view>
            <view v-if="!editingProductId" @tap="chooseAndRecognizeAny(true)">{{ isBatchRecognizing ? '导入中…' : '导入菜单' }}</view>
          </view>
          <view class="recognition-card" v-if="recognitionText">
            <text class="recognition-title">识别结果</text>
            <text class="recognition-desc">{{ recognitionText }}</text>
          </view>

          <view class="add-field">
            <text class="add-label">分类</text>
            <view class="category-picker">
              <text
                v-for="(category, index) in categories"
                :key="category"
                class="category-option"
                :class="{ selected: addCategory === index }"
                @click="selectAddCategory(index)"
              >{{ category }}</text>
            </view>
          </view>

          <view class="add-field">
            <text class="add-label">物品名称</text>
            <input class="add-input" v-model="addName" placeholder="例：冰美式" placeholder-class="placeholder" maxlength="16" always-embed="true" />
          </view>
          <view class="add-field">
            <text class="add-label">品牌</text>
            <scroll-view class="brand-scroll" scroll-x :show-scrollbar="false">
              <view class="brand-row">
                <text
                  v-for="brand in brandOptions"
                  :key="brand"
                  class="brand-option"
                  :class="{ selected: addBrand === brand }"
                  @click="addBrand = brand"
                >{{ brand }}</text>
              </view>
            </scroll-view>
            <input
              v-if="addBrand === '自定义'"
              class="add-input brand-input"
              v-model="customBrand"
              placeholder="输入品牌名称"
              placeholder-class="placeholder"
              maxlength="16"
              always-embed="true"
            />
          </view>
          <view class="add-field" v-if="showSugarField">
            <text class="add-label">默认糖度</text>
            <view class="sugar-picker">
              <text
                v-for="sugar in sugarOptions"
                :key="sugar"
                class="sugar-option"
                :class="{ selected: addDefaultSugar === sugar }"
                @click="addDefaultSugar = sugar"
              >{{ sugar }}</text>
            </view>
          </view>
          <view class="add-field">
            <text class="add-label">描述</text>
            <input class="add-input" v-model="addDesc" placeholder="例：少冰、三分糖" placeholder-class="placeholder" maxlength="28" always-embed="true" />
          </view>

          <view class="add-actions">
            <view class="add-cancel" @click="closeAddModal">取消</view>
            <view class="add-confirm" @click="saveGoods">{{ isSavingGoods ? '保存中…' : editingProductId ? '保存修改' : '确认添加' }}</view>
          </view>
        </view>
      </view>
    </view>
    </block>

    <block v-if="showDetailModal && detailItem">
    <view class="detail-overlay" :class="{ show: detailModalReady }" @tap="closeDetail">
      <view class="detail-modal" @tap.stop>
        <view class="detail-modal-header">
          <text class="detail-modal-close" @tap="closeDetail">×</text>
        </view>
        <view class="detail-body" v-if="detailItem">
          <text class="detail-name">{{ detailItem.name }}</text>
          <view class="like" @tap="toggleLike">{{ likes.includes(detailItem.id) ? '♥ 已喜欢' : '♡ 喜欢' }}</view>
          <text class="detail-brand" v-if="detailItem.brand && detailItem.brand !== '自定义'">{{ detailItem.brand }}</text>
          <text class="detail-desc">{{ detailItem.desc }}</text>
          <view class="detail-options" v-if="detailNeedsOptions">
            <view class="detail-option-group">
              <text class="detail-option-title">甜度</text>
              <view class="detail-option-row">
                <text
                  v-for="sugar in sugarOptions"
                  :key="sugar"
                  class="detail-option"
                  :class="{ selected: detailSugar === sugar }"
                @tap="detailSugar = sugar"
                >{{ sugar }}</text>
              </view>
            </view>
            <view class="detail-option-group">
              <text class="detail-option-title">大小杯</text>
              <view class="detail-option-row">
                <text
                  v-for="size in sizeOptions"
                  :key="size"
                  class="detail-option"
                  :class="{ selected: detailSize === size }"
                @tap="detailSize = size"
                >{{ size }}</text>
              </view>
            </view>
            <view class="detail-option-group">
              <text class="detail-option-title">小料</text>
              <view class="detail-option-row">
                <text
                  v-for="topping in toppingOptions"
                  :key="topping"
                  class="detail-option"
                  :class="{ selected: detailTopping === topping }"
                  @tap="detailTopping = topping"
                >{{ topping }}</text>
              </view>
              <input
                class="detail-custom-input"
                v-if="detailTopping === '自定义'"
                v-model="detailCustomTopping"
                placeholder="输入想加的小料"
                placeholder-class="placeholder"
                maxlength="12"
                always-embed="true"
              />
            </view>
          </view>
          <view class="destination">
            <button v-for="dest in destinations" :key="dest.kind" class="detail-shopping-btn" :disabled="isAddingToList" @tap="addDetailToShoppingList(dest.kind)">{{dest.label}}</button>
          </view>
          <view class="detail-actions">
            <view class="detail-delete-btn" @tap="deleteDetailProduct">删除</view>
            <view class="detail-edit-btn" @tap="editDetailProduct">编辑</view>
          </view>
        </view>
      </view>
    </view>
    </block>
    <StickerAlbum v-if="showAlbum" @close="showAlbum=false"/>
    <BottomNav active="library" parent="mine" />
  </view>
</template>

<script setup>
import { computed, ref, shallowRef } from 'vue'
import { onShow } from '@dcloudio/uni-app'
import { choosePhotos } from '../../utils/photos'
import StickerAlbum from '../../components/StickerAlbum.vue'
import BottomNav from '../../components/BottomNav.vue'
import {
  addProduct,
  addProducts,
  cachedProducts,
  createSmartCover,
  deleteProduct,
  getErrorMessage,
  personalList,
  listProducts,
  recognizeMenuImages,
  recognizeProductImage,
  uploadProductImage,
  updateProduct
} from '../../utils/menuApi'
import { defaultSticker } from '../../utils/stickers'
import { getSession } from '../../utils/auth'

const categories = ['咖啡', '果茶', '奶茶', '便利店', '其他', '常用物品']

const icons = ['咖', '果', '奶', '便', '其', '物']
const search = ref('')
const activeTab = ref(-1)
const showAddModal = ref(false)
const showDetailModal = ref(false)
const detailModalReady = ref(false)
const flippingProductId = ref('')
const menuItems = shallowRef([])
const failedImages = ref({})
function imageFailed(product) {
  if (product.imageUrl) failedImages.value[product.id] = product.imageUrl
}
const likes = ref([])
const likesKey = () => 'cornLikes:' + activeAccount.value
function toggleLike() {
  const id = detailItem.value?.id
  if (!id || getSession()?.userId !== activeAccount.value) return
  const next = likes.value.includes(id) ? likes.value.filter(value => value !== id) : [id, ...likes.value]
  try {
    uni.setStorageSync(likesKey(),next)
    likes.value = next
  } catch {
    uni.showToast({title:'本机保存失败',icon:'none'})
  }
}
const detailItem = ref(null)
const detailSugar = ref('')
const detailSize = ref('')
const detailTopping = ref('无小料')
const detailCustomTopping = ref('')
const isAddingToList = ref(false)
let pendingHouseholdItem
const destinations = [{kind:'need',label:'我需要'},{kind:'bring',label:'我要带'},{kind:'buy',label:'我要买'}]
const showAlbum = ref(false)

const addName = ref('')
const addPrice = ref('')
const addDesc = ref('')
const addIcon = ref('咖')
const addImageUrl = ref('')
const addBrand = ref('自定义')
const customBrand = ref('')
const addDefaultSugar = ref('五分糖')
const addCategory = ref(0)
const editingProductId = ref('')
const originalPhoto = ref('')
const cutoutPhoto = ref('')
const cutting = ref(false)
const busy = computed(() => cutting.value || isSavingGoods.value || isRecognizing.value || isBatchRecognizing.value)
const isSavingGoods = ref(false)
const isRecognizing = ref(false)
const isBatchRecognizing = ref(false)
const recognitionText = ref('')
const recognitionTaskId = ref(0)
const activeAccount = ref('')

const searchKeyword = computed(() => cleanRecognizedText(search.value, 20).toLowerCase())

onShow(() => {
  const session = getSession()
  if (!session) {
    uni.reLaunch({ url: '/pages/index/index' })
    return
  }
  const accountKey = session.userId || session.account
  if (activeAccount.value && activeAccount.value !== accountKey) {
    resetRuntimeState()
  }
  if (activeAccount.value !== accountKey) menuItems.value = normalizeProductList(cachedProducts())
  activeAccount.value = accountKey
  likes.value = uni.getStorageSync(likesKey()) || []
  loadProducts()
})

const searchIndex = computed(() => menuItems.value.map(item =>
  [item.name, item.desc, item.brand, stampCategoryText(item)].join(' ').toLowerCase()
))

const filteredList = computed(() => {
  const keyword = searchKeyword.value
  if (!keyword) {
    if (activeTab.value === -1) return menuItems.value
    return menuItems.value.filter(item => activeTab.value === -2 ? likes.value.includes(item.id) : item.category === activeTab.value)
  }
  const index = searchIndex.value
  return menuItems.value.filter((_, i) => index[i].includes(keyword))
})

function stampCategoryText(item = {}) {
  const category = categories[Number(item.category || 0)]
  return category || '其他'
}

async function loadProducts() {
  try {
    const current = menuItems.value
    const rows = await listProducts()
    if (menuItems.value === current) menuItems.value = normalizeProductList(rows)
  } catch (error) {
    uni.showToast({ title: getErrorMessage(error, '物品加载失败'), icon: 'none' })
  }
}

function normalizeProductList(products = []) {
  const seen = new Set()
  const result = []
  for (const item of Array.isArray(products) ? products : []) {
    if (!item) continue
    const category = clampCategory(item.category)
    const name = cleanRecognizedText(item.name, 24)
    const id = cleanRecognizedText(item.id, 80) || `local-${name}-${category}`
    if (!name || seen.has(id)) continue
    seen.add(id)
    result.push({
      ...item, id, name, category,
      brand: cleanRecognizedText(item.brand, 16) || '自定义',
      desc: cleanRecognizedText(item.desc, 28) || '暂无描述',
      icon: cleanRecognizedText(item.icon, 1) || icons[category] || '其',
      imageUrl: normalizeCoverUrl(item.imageUrl),
      price: Number(item.price || 0) > 0 ? Number(item.price) : 1
    })
  }
  return result
}

const brandOptions = ['自定义', '瑞幸', '星巴克', '喜茶', '奈雪的茶', '古茗', '茶百道', '霸王茶姬', '沪上阿姨', '蜜雪冰城', 'CoCo', '一点点', '乐事', '奥利奥', '可口可乐']
const sugarOptions = ['正常糖', '七分糖', '五分糖', '三分糖', '无糖']
const sizeOptions = ['中杯', '大杯', '小杯']
const toppingOptions = ['无小料', '珍珠', '椰果', '奶盖', '芋圆', '自定义']
const sugarCategorySet = new Set([0, 1, 2])
const showSugarField = computed(() => sugarCategorySet.has(Number(addCategory.value || 0)))
const detailNeedsOptions = computed(() => detailItem.value && sugarCategorySet.has(Number(detailItem.value.category || 0)))

function openAddModal() {
  dismissInputs()

  showDetailModal.value = false
  detailItem.value = null
  editingProductId.value = ''
  resetCover()
  addCategory.value = activeTab.value >= 0 ? activeTab.value : 5
  addName.value = ''
  addPrice.value = ''
  addDesc.value = ''
  addBrand.value = '自定义'
  customBrand.value = ''
  addDefaultSugar.value = sugarOptions[2]
  addIcon.value = icons[addCategory.value] || '其'
  recognitionText.value = ''
  showAddModal.value = true
}

function closeAddModal() {
  if (isSavingGoods.value || cutting.value) return
  dismissInputs()
  recognitionTaskId.value += 1
  showAddModal.value = false
  isRecognizing.value = false
  isBatchRecognizing.value = false
  uni.hideLoading()
}

function clearSearch() {
  search.value = ''
  dismissInputs()
}

function goHome() {
  uni.redirectTo({ url: '/pages/home/home' })
}

function openEditModal(item) {
  editingProductId.value = item.id
  addCategory.value = Number(item.category || 0)
  activeTab.value = addCategory.value
  addName.value = item.name
  addPrice.value = String(item.price)
  addDesc.value = item.desc
  addIcon.value = item.icon
  resetCover(item.imageUrl)
  recognitionText.value = ''
  setBrandForEdit(item.brand || '')
  addDefaultSugar.value = item.defaultSugar || sugarOptions[2]
  showAddModal.value = true
}

function setBrandForEdit(brand) {
  if (brand && brandOptions.includes(brand)) {
    addBrand.value = brand
    customBrand.value = ''
    return
  }
  addBrand.value = '自定义'
  customBrand.value = brand === '自定义' ? '' : brand
}

function resolveBrand() {
  if (addBrand.value !== '自定义') {
    return addBrand.value
  }
  return cleanRecognizedText(customBrand.value, 16) || '自定义'
}

function resetCover(url = '') {
  originalPhoto.value = url.includes('/product-images/') ? url : ''
  cutoutPhoto.value = url.includes('/smart-covers/') ? url : ''
  addImageUrl.value = url
}

async function chooseProductImage() {
  if (busy.value) return
  const task = recognitionTaskId.value
  const [path] = await choosePhotos()
  if (!path || !showAddModal.value || task !== recognitionTaskId.value) return
  resetCover()
  originalPhoto.value = path
  addImageUrl.value = path
}

async function selectCover(mode) {
  if (busy.value) return
  if (mode === 'auto') {
    addImageUrl.value = ''
    return
  }
  if (mode === 'cutout' && cutoutPhoto.value) {
    addImageUrl.value = cutoutPhoto.value
    return
  }
  if (!originalPhoto.value) await chooseProductImage()
  if (!originalPhoto.value || busy.value || !showAddModal.value) return
  if (mode === 'original') {
    addImageUrl.value = originalPhoto.value
    return
  }
  const task = recognitionTaskId.value
  cutting.value = true
  uni.showLoading({ title: '正在抠图', mask: true })
  try {
    const fileID = await uploadOriginal(originalPhoto.value)
    if (task !== recognitionTaskId.value) return
    if (addImageUrl.value === originalPhoto.value) addImageUrl.value = fileID
    originalPhoto.value = fileID
    const result = await withTimeout(createSmartCover(fileID), 45000, '抠图超时，请重试')
    if (task !== recognitionTaskId.value) return
    const cover = normalizeCoverUrl(result?.fileID)
    if (!cover.includes('/smart-covers/')) throw new Error('未能提取主体')
    cutoutPhoto.value = cover
    addImageUrl.value = cover
  } catch (error) {
    if (task === recognitionTaskId.value) {
      uni.showModal({ title: '抠图失败', content: '建议换用背景简单的照片，也可以继续使用原图或推荐贴纸。', showCancel: false })
    }
  } finally {
    if (task === recognitionTaskId.value) {
      cutting.value = false
      uni.hideLoading()
    }
  }
}

async function chooseAndRecognizeAny(menu) {
  if (busy.value) return
  const task = recognitionTaskId.value
  const filePaths = await choosePhotos(null, menu ? 9 : 1)
  if (!filePaths.length || !showAddModal.value || task !== recognitionTaskId.value) return
  if (!menu) {
    await recognizeSingleFile(filePaths[0])
    return
  }

  const taskId = recognitionTaskId.value + 1
  recognitionTaskId.value = taskId
  isBatchRecognizing.value = true
  recognitionText.value = ''
  uni.showLoading({ title: '批量识别中', mask: true })

  try {
    const fileIDs = []
    for (let i = 0; i < filePaths.length; i += 3) {
      const batch = filePaths.slice(i, i + 3)
      fileIDs.push(...await Promise.all(batch.map(path =>
        withTimeout(uploadProductImage(path), 20000, '图片上传超时，请重试')
      )))
      if (taskId !== recognitionTaskId.value || !showAddModal.value) return
    }
    const products = await withTimeout(recognizeMenuImagesInChunks(fileIDs, 3), 60000, '批量识别超时，请减少图片数量')
    if (taskId !== recognitionTaskId.value || !showAddModal.value) return
    uni.hideLoading()
    await confirmAndSaveRecognizedProducts(products)
  } catch (error) {
    uni.showToast({ title: getErrorMessage(error, '批量识别失败'), icon: 'none' })
  } finally {
    if (taskId === recognitionTaskId.value) {
      isBatchRecognizing.value = false
      uni.hideLoading()
    }
  }
}

async function recognizeSingleFile(filePath) {
  const taskId = recognitionTaskId.value + 1
  recognitionTaskId.value = taskId
  recognitionText.value = ''
  isRecognizing.value = true
  if (!addImageUrl.value) {
    originalPhoto.value = filePath
    cutoutPhoto.value = ''
  }
  uni.showLoading({ title: '识别物品', mask: true })

  try {
    const cloudFileID = await withTimeout(uploadProductImage(filePath), 20000, '图片上传超时，请重试')
    if (taskId !== recognitionTaskId.value) return
    if (originalPhoto.value === filePath) originalPhoto.value = cloudFileID
    const result = await withTimeout(recognizeProductImage(cloudFileID), 45000, '识别超时，请换一张更清晰的图')
    if (taskId !== recognitionTaskId.value || !showAddModal.value) return
    const applied = applyRecognizedProduct(result)
    if (applied) {
      uni.showToast({ title: '已自动填写', icon: 'success' })
    } else {
      recognitionText.value = ''
      uni.showToast({ title: '没识别到物品，请换图或手动填写', icon: 'none' })
    }
  } catch (error) {
    uni.showToast({ title: getErrorMessage(error, '识别失败，请手动填写'), icon: 'none' })
  } finally {
    if (taskId === recognitionTaskId.value) {
      isRecognizing.value = false
      uni.hideLoading()
    }
  }
}

function withTimeout(promise, duration, message) {
  let timer
  return Promise.race([
    promise,
    new Promise((resolve, reject) => {
      timer = setTimeout(() => reject(new Error(message)), duration)
    })
  ]).finally(() => clearTimeout(timer))
}

async function recognizeMenuImagesInChunks(fileIDs = [], chunkSize = 3) {
  const allProducts = []
  for (let index = 0; index < fileIDs.length; index += chunkSize) {
    const chunk = fileIDs.slice(index, index + chunkSize)
    const products = await recognizeMenuImages(chunk)
    allProducts.push(...products)
  }
  return dedupeRecognizedProducts(allProducts)
}

function dedupeRecognizedProducts(products = []) {
  const seen = new Set()
  return products.filter(item => {
    const key = [
      cleanRecognizedText(item.name, 24),
      cleanRecognizedText(item.brand, 16),
      Number(item.category || 0)
    ].join('|')
    if (!key.trim() || seen.has(key)) return false
    seen.add(key)
    return true
  })
}

function confirmAndSaveRecognizedProducts(products = []) {
  const normalized = products
    .map(item => normalizeBatchProduct(item))
    .filter(item => item.name)

  if (!normalized.length) {
    uni.showToast({ title: '未识别到可添加物品', icon: 'none' })
    return Promise.resolve()
  }

  return new Promise((resolve) => {
    uni.showModal({
      title: '批量添加物品',
      content: `识别到 ${products.length} 个，${normalized.length} 个可直接添加。是否确认入库？`,
      confirmText: '添加',
      success: async (res) => {
        if (!res.confirm) {
          resolve()
          return
        }

        uni.showLoading({ title: '正在添加', mask: true })
        try {
          const rows = normalized.map(product => ({
            ...product, id: `goods-${Date.now()}-${Math.random().toString(36).slice(2)}`
          }))
          const saved = await addProducts(rows)
          menuItems.value = normalizeProductList([...saved.slice().reverse(), ...menuItems.value])
          activeTab.value = saved[0].category
          showAddModal.value = false
          const partial = saved.length !== rows.length
          uni.showToast({ title: partial ? `已添加 ${saved.length}/${rows.length} 个` : `已添加 ${saved.length} 个`, icon: partial ? 'none' : 'success' })
        } catch (error) {
          uni.showToast({ title: getErrorMessage(error, '添加失败，请重试'), icon: 'none' })
        } finally {
          uni.hideLoading()
          resolve()
        }
      },
      fail: () => resolve()
    })
  })
}

function normalizeBatchProduct(item = {}) {
  const category = clampCategory(item.category)
  const desc = cleanRecognizedText(item.desc, 28) ||
    [item.flavor, item.defaultSugar, item.toppings, item.size]
      .map(value => cleanRecognizedText(value, 12))
      .filter(Boolean)
      .join('、') ||
    '暂无描述'
  return {
    category,
    icon: cleanRecognizedText(item.icon, 1) || icons[category] || '其',
    imageUrl: '',
    brand: cleanRecognizedText(item.brand, 16) || '自定义',
    defaultSugar: sugarCategorySet.has(category) ? cleanRecognizedText(item.defaultSugar, 8) : '',
    name: cleanRecognizedText(item.name, 16),
    price: Number(item.price || 0) > 0 ? Number(item.price) : 1,
    desc: desc.slice(0, 28) || '暂无描述'
  }
}

function clampCategory(category) {
  const index = Number(category)
  if (!Number.isFinite(index)) return addCategory.value
  return Math.max(0, Math.min(categories.length - 1, Math.round(index)))
}

function setBrandValue(brand) {
  const brandText = cleanRecognizedText(brand, 16)
  if (!brandText) return
  if (brandOptions.includes(brandText)) {
    addBrand.value = brandText
    customBrand.value = ''
  } else {
    addBrand.value = '自定义'
    customBrand.value = brandText
  }
}

function cleanRecognizedText(value, maxLength = 28) {
  if (value === null || value === undefined || typeof value === 'boolean') return ''
  if (typeof value === 'number') return Number.isFinite(value) ? String(value) : ''
  if (Array.isArray(value)) {
    return value
      .map(item => cleanRecognizedText(item, maxLength))
      .filter(Boolean)
      .join('、')
      .slice(0, maxLength)
  }
  if (typeof value === 'object') {
    const keys = ['name', 'brand', 'text', 'value', 'label', 'title', 'desc', 'description']
    for (const key of keys) {
      const text = cleanRecognizedText(value[key], maxLength)
      if (text) return text
    }
    return ''
  }
  const text = String(value)
    .replace(/\[object Object\]/g, '')
    .replace(/^(true|false|null|undefined)$/i, '')
    .trim()
  if (isMachineToken(text)) return ''
  return text.slice(0, maxLength)
}

function normalizeCoverUrl(value) {
  const text = String(value || '').trim()
  return /^(cloud|https):\/\/[^/]+\/(smart-covers|product-images)\//.test(text) ? text : ''
}

function isMachineToken(text) {
  const value = String(text || '').trim()
  return /^[a-z]\d{1,3}_[a-z0-9]{1,8}$/i.test(value) ||
    /^e[0-9a-f]{1,4}_[0-9a-f]{1,6}$/i.test(value) ||
    /^[a-z]{1,3}_[a-z0-9]{1,8}$/i.test(value)
}

function applyRecognizedProduct(result = {}) {
  const name = cleanRecognizedText(result.name, 16)
  if (!name) return false
  addCategory.value = clampCategory(result.category)
  activeTab.value = addCategory.value
  addIcon.value = cleanRecognizedText(result.icon, 1) || icons[addCategory.value] || '其'

  addName.value = name

  addPrice.value = Number(result.price || 0) > 0 ? String(result.price) : '1'

  const desc = cleanRecognizedText(result.desc, 28) ||
    [result.flavor, result.defaultSugar, result.toppings, result.size]
      .map(item => cleanRecognizedText(item, 12))
      .filter(Boolean)
      .join('、')
  if (desc) addDesc.value = desc.slice(0, 28)

  setBrandValue(result.brand)

  const sugar = cleanRecognizedText(result.defaultSugar, 8)
  if (sugar && sugarOptions.includes(sugar)) {
    addDefaultSugar.value = sugar
  }

  const specs = [result.brand, result.flavor, result.defaultSugar, result.toppings, result.size]
    .map(item => cleanRecognizedText(item, 16))
    .filter(Boolean)
  recognitionText.value = specs.length ? specs.join(' · ') : '已根据图片填入物品信息，请确认后保存。'
  return true
}

function selectAddCategory(index) {
  addCategory.value = index
  if (!editingProductId.value) {
    addIcon.value = icons[index] || '其'
  }
}

async function saveGoods() {
  if (busy.value) return

  const name = cleanRecognizedText(addName.value, 16)
  const price = Number(addPrice.value) || 1

  if (!name) {
    uni.showToast({ title: '请输入物品名称', icon: 'none' })
    return
  }

  isSavingGoods.value = true
  try {
    const imageUrl = await uploadOriginal(addImageUrl.value)
    if (imageUrl && addImageUrl.value === originalPhoto.value) originalPhoto.value = imageUrl
    addImageUrl.value = imageUrl
    const payload = {
      id: editingProductId.value || `goods-${Date.now()}`,
      category: addCategory.value,
      icon: addIcon.value,
      imageUrl,
      brand: resolveBrand(),
      defaultSugar: showSugarField.value ? addDefaultSugar.value : '',
      name,
      price,
      desc: cleanRecognizedText(addDesc.value, 28) || '暂无描述',
      createdAt: Date.now()
    }
    const product = editingProductId.value
      ? await updateProduct(payload)
      : await addProduct(payload)
    const normalizedProduct = normalizeProductList([product])[0]

    menuItems.value = editingProductId.value
      ? menuItems.value.map(item => item.id === product.id ? (normalizedProduct || product) : item)
      : [normalizedProduct || product, ...menuItems.value.filter(item => item.id !== product.id)]

    activeTab.value = Number(product.category || 0)
    showAddModal.value = false
    editingProductId.value = ''
    addImageUrl.value = ''
    uni.showToast({ title: '保存成功', icon: 'success' })
  } catch (error) {
    uni.showToast({ title: getErrorMessage(error, '保存失败，请稍后重试'), icon: 'none' })
  } finally {
    isSavingGoods.value = false
  }
}

async function uploadOriginal(source) {
  if (!source || normalizeCoverUrl(source)) return source
  const fileID = await withTimeout(uploadProductImage(source), 20000, '图片上传超时，请重试')
  if (!normalizeCoverUrl(fileID)) throw new Error('图片上传失败，请重试')
  return fileID
}

function removeGoods(item) {
  uni.showModal({
    title: '删除物品',
    content: `确定删除「${item.name}」吗？`,
    confirmText: '删除',
    confirmColor: '#d95745',
    success: async (res) => {
      if (!res.confirm) return
      try {
        await deleteProduct(item.id)
        menuItems.value = menuItems.value.filter(product => product.id !== item.id)

        uni.showToast({ title: '已删除', icon: 'none' })
      } catch (error) {
        uni.showToast({ title: getErrorMessage(error, '删除失败，请稍后重试'), icon: 'none' })
      }
    }
  })
}

function showDetail(item) {
  if (!item) return
  dismissInputs()
  showAddModal.value = false

  detailModalReady.value = false
  const productId = cleanRecognizedText(item && item.id, 80)
  flippingProductId.value = productId
  detailItem.value = item
  detailSugar.value = item.defaultSugar || sugarOptions[2]
  detailSize.value = '中杯'
  detailTopping.value = '无小料'
  detailCustomTopping.value = ''
  showDetailModal.value = true
  setTimeout(() => {
    detailModalReady.value = true
  }, 30)
  setTimeout(() => {
    flippingProductId.value = ''
  }, 260)
}

function detailSpecs() {
  const topping = detailTopping.value === '自定义'
    ? cleanRecognizedText(detailCustomTopping.value, 12)
    : detailTopping.value
  return detailNeedsOptions.value
    ? [detailSugar.value, detailSize.value, topping === '无小料' ? '' : topping].filter(Boolean)
    : []
}

async function addDetailToShoppingList(kind) {
  if (!detailItem.value || isAddingToList.value) return
  const product = detailItem.value
  const description = product.desc === '暂无描述' ? '' : product.desc
  const item = {
    name: product.name, kind,
    brand: product.brand === '自定义' ? '' : product.brand,
    note: [...new Set([...detailSpecs(), description].filter(Boolean))].join('、'),
    store: detailNeedsOptions.value ? '饮品店' : ''
  }
  const key = JSON.stringify(item)
  if (pendingHouseholdItem?.key !== key) {
    pendingHouseholdItem = { key, id: `menu-${Date.now()}-${Math.random().toString(36).slice(2)}` }
  }
  isAddingToList.value = true
  try {
    await personalList('add',{item,itemId:pendingHouseholdItem.id})
    pendingHouseholdItem=null
    closeDetail()
    uni.showToast({title:'已加入私人清单',icon:'success'})
  } catch(error) {
    uni.showToast({title:getErrorMessage(error,'添加失败'),icon:'none'})
  } finally {
    isAddingToList.value = false
  }
}

function editDetailProduct() {
  if (!detailItem.value) return
  const item = detailItem.value
  closeDetail(true)
  openEditModal(item)
}

function deleteDetailProduct() {
  if (!detailItem.value) return
  const item = detailItem.value
  closeDetail(true)
  removeGoods(item)
}

function closeDetail(immediate = false) {
  dismissInputs()
  detailModalReady.value = false
  const clear = () => {
    showDetailModal.value = false
    detailItem.value = null
    detailSugar.value = ''
    detailSize.value = ''
    detailTopping.value = '无小料'
    detailCustomTopping.value = ''
  }
  if (immediate) clear()
  else setTimeout(clear, 180)
}

function resetRuntimeState() {
  recognitionTaskId.value += 1
  cutting.value = false
  resetCover()
  failedImages.value = {}
  showAlbum.value = false
  pendingHouseholdItem = null
  search.value = ''
  activeTab.value = -1

  showAddModal.value = false
  showDetailModal.value = false
  detailModalReady.value = false
  flippingProductId.value = ''

  detailItem.value = null
  detailSugar.value = ''
  detailSize.value = ''
  detailTopping.value = '无小料'
  detailCustomTopping.value = ''

  editingProductId.value = ''
  addBrand.value = '自定义'
  customBrand.value = ''
  addDefaultSugar.value = sugarOptions[2]
  isRecognizing.value = false
  isBatchRecognizing.value = false
  recognitionText.value = ''
}

function dismissInputs() {
  try {
    uni.hideKeyboard()
  } catch (error) {
    // 某些运行时没有暴露 hideKeyboard，忽略即可。
  }
}
</script>

<style>
page {
  background: #F7F6F1;
}
</style>

<style scoped>
.destination{display:flex;gap:12rpx}.destination .detail-shopping-btn{flex:1;font-size:24rpx;padding:0;margin:18rpx 0}
.page {
  min-height: 100vh;
  padding: 0 0 calc(210rpx + env(safe-area-inset-bottom));
  box-sizing: border-box;
  background: #F7F6F1;
  overflow: visible;
}



.top-bar {
  padding: 124rpx 32rpx 40rpx;
  background:
    radial-gradient(circle at 82% 0%, rgba(255, 214, 10, 0.18), transparent 34%),
    linear-gradient(180deg, #FAF9F4 0%, #F7F6F1 100%);
  display: flex;
  align-items: flex-start;
  color: #1D1D1F;
  position: relative;
}

.home-mini {
  position: absolute;
  left: 32rpx;
  top: 76rpx;
  height: 48rpx;
  padding: 0 18rpx;
  border-radius: 18rpx;
  background: rgba(255, 255, 255, 0.86);
  border: 1px solid rgba(60, 60, 67, 0.10);
  color: #A85F00;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 22rpx;
  font-weight: 900;
  box-shadow: 0 8rpx 20rpx rgba(60, 60, 67, 0.08);
}

.store-label {
  display: block;
  font-size: 24rpx;
  font-weight: 800;
  color: #8E8E93;
  margin-bottom: 16rpx;
  line-height: 1.45;
}

.top-title {
  display: block;
  font-size: 48rpx;
  font-weight: 900;
  line-height: 1.26;
}

.top-subtitle {
  display: block;
  margin-top: 16rpx;
  font-size: 25rpx;
  color: #6E6E73;
  line-height: 1.6;
}

.search-bar {
  margin: -20rpx 32rpx 22rpx;
  min-height: 88rpx;
  border-radius: 26rpx;
  background: rgba(255, 255, 255, 0.86);
  display: flex;
  align-items: center;
  padding: 0 24rpx;
  box-sizing: border-box;
  border: 1px solid rgba(60, 60, 67, 0.10);
  box-shadow: 0 12rpx 30rpx rgba(60, 60, 67, 0.10);
  backdrop-filter: blur(24rpx);
}

.search-icon {
  width: 42rpx;
  font-size: 34rpx;
  color: #8E8E93;
}

.search-input {
  flex: 1;
  height: 86rpx;
  font-size: 27rpx;
  color: #1D1D1F;
}

.placeholder {
  color: #AEAEB2;
}

.clear-search {
  width: 46rpx;
  height: 46rpx;
  border-radius: 50%;
  background: rgba(242, 242, 247, 0.92);
  color: #6E6E73;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 34rpx;
}

.tabs {
  white-space: nowrap;
  padding: 0 32rpx;
  margin-bottom: 22rpx;
  box-sizing: border-box;
}

.tab-item {
  display: inline-flex;
  align-items: center;
  height: 64rpx;
  padding: 0 28rpx;
  margin-right: 14rpx;
  border-radius: 22rpx;
  background: rgba(255, 255, 255, 0.78);
  color: #6E6E73;
  border: 1px solid rgba(60, 60, 67, 0.10);
  font-size: 25rpx;
  font-weight: 800;
}

.tab-item.active {
  background: rgba(255, 179, 64, 0.20);
  color: #1D1D1F;
  border-color: rgba(255, 159, 10, 0.24);
}

.product-list {
  padding: 0 32rpx;
  box-sizing: border-box;
  min-height: 520rpx;
}

.product-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 18rpx;
  padding-bottom: 34rpx;
}

.product-card.flipping { opacity:.92; }
.product-card {
  min-width: 0;
  overflow: hidden;
  height: 306rpx;
  transition: opacity .18s;
  border-radius: 28rpx;
  box-sizing: border-box;
  padding: 12rpx 12rpx 14rpx;
  background: rgba(255, 253, 246, 0.92);
  border: 1px solid rgba(176, 136, 78, 0.12);
  box-shadow: 0 12rpx 26rpx rgba(87, 69, 42, 0.08);
}

.display-stage {
  position: relative;
  height: 226rpx;
  margin-bottom: 10rpx;
  display: flex;
  align-items: center;
  justify-content: center;
  background: radial-gradient(ellipse at 50% 84%, #f6e5cc 0%, transparent 62%);
  border-radius: 26rpx;
}

.display-stage::before {
  content: "";
  position: absolute;
  bottom: 12rpx;
  width: 64%;
  height: 30rpx;
  border-radius: 50%;
  border: 2rpx solid #ebd5b6;
  background: #fff7e8;
  box-shadow: 0 6rpx 0 #f1dfc6;
}

.display-stage .product-image {
  position: relative;
  width: 90%;
  height: 94%;
  border-radius: 22rpx;
}

.like { margin: 10rpx auto; padding: 8rpx 20rpx; color: #a95036; background: #fff0df; border-radius: 24rpx; font-size: 24rpx; width: fit-content; }

.product-image {
  width: 100%;
  height: 100%;
  display: block;
  filter: drop-shadow(0 10rpx 12rpx rgba(60, 60, 67, 0.16));
}

.product-name {
  max-width: 100%;
  display: block;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  font-size: 26rpx;
  font-weight: 900;
  color: #1D1D1F;
  line-height: 1.35;
  text-align: center;
}

.empty-state {
  min-height: 520rpx;
  border-radius: 28rpx;
  border: 1px dashed rgba(60, 60, 67, 0.18);
  background: rgba(255, 255, 255, 0.72);
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 14rpx;
  padding: 44rpx 28rpx;
}

.empty-icon {
  width: 96rpx;
  height: 96rpx;
  border-radius: 28rpx;
  background: #FFE6A7;
  color: #1D1D1F;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 48rpx;
  font-weight: 900;
}

.empty-title {
  font-size: 31rpx;
  font-weight: 900;
  color: #1D1D1F;
}

.empty-desc {
  font-size: 25rpx;
  color: #6E6E73;
}

.empty-add-btn {
  height: 72rpx;
  padding: 0 34rpx;
  border-radius: 22rpx;
  background: #FFB340;
  color: #1D1D1F;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 27rpx;
  font-weight: 900;
  margin-top: 12rpx;
}

.floating-add {
  position: fixed;
  right: 34rpx;
  bottom: calc(254rpx + env(safe-area-inset-bottom));
  z-index: 920;
  width: 86rpx;
  height: 86rpx;
  border-radius: 50%;
  background: #FF9F0A;
  color: #fff;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 46rpx;
  font-weight: 900;
  box-shadow: 0 16rpx 34rpx rgba(255, 159, 10, 0.30);
}

.floating-add {
  bottom: calc(150rpx + env(safe-area-inset-bottom));
}

.add-overlay,
.detail-overlay {
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, 0.32);
  opacity: 0;
  pointer-events: none;
  transition: opacity 0.25s;
}

.add-overlay.show,
.detail-overlay.show {
  opacity: 1;
  pointer-events: all;
}


.add-modal {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  background: rgba(255, 255, 255, 0.96);
  border-radius: 38rpx 38rpx 0 0;
  padding: 32rpx 32rpx calc(32rpx + env(safe-area-inset-bottom));
  box-sizing: border-box;
}


.add-modal-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  margin-bottom: 26rpx;
}

.add-modal-title {
  display: block;
  font-size: 34rpx;
  font-weight: 900;
  color: #1D1D1F;
  line-height: 1.35;
}

.add-modal-sub {
  display: block;
  margin-top: 10rpx;
  font-size: 23rpx;
  color: #8E8E93;
}

.clear-btn {
  font-size: 25rpx;
  font-weight: 900;
  color: #d95745;
}

.add-overlay {
  z-index: 960;
}

.add-modal {
  max-height: 82vh;
  overflow-y: auto;
}

.add-modal-close,
.detail-modal-close {
  width: 52rpx;
  height: 52rpx;
  border-radius: 18rpx;
  background: rgba(242, 242, 247, 0.90);
  display: flex;
  align-items: center;
  justify-content: center;
  color: #6E6E73;
  font-size: 36rpx;
}

.add-form {
  display: flex;
  flex-direction: column;
  gap: 24rpx;
}

.recognition-card {
  padding: 22rpx 24rpx;
  border-radius: 24rpx;
  background: linear-gradient(135deg, rgba(215, 229, 141, 0.34), rgba(255, 244, 203, 0.72));
  border: 1px solid rgba(138, 157, 18, 0.16);
}

.recognition-title {
  display: block;
  font-size: 24rpx;
  font-weight: 900;
  color: #617000;
  line-height: 1.45;
}

.recognition-desc {
  display: block;
  margin-top: 8rpx;
  font-size: 24rpx;
  color: #1D1D1F;
  line-height: 1.55;
}

.add-field {
  display: flex;
  flex-direction: column;
  gap: 10rpx;
}

.add-field.row {
  flex-direction: row;
  gap: 18rpx;
}

.category-picker {
  display: flex;
  flex-wrap: wrap;
  gap: 12rpx;
}

.category-option {
  height: 60rpx;
  padding: 0 22rpx;
  border-radius: 18rpx;
  background: rgba(242, 242, 247, 0.86);
  border: 2rpx solid transparent;
  color: #6E6E73;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 24rpx;
  font-weight: 900;
}

.category-option.selected {
  background: rgba(255, 179, 64, 0.18);
  border-color: rgba(255, 159, 10, 0.24);
  color: #1D1D1F;
}

.brand-scroll {
  white-space: nowrap;
}

.brand-row {
  display: inline-flex;
  gap: 12rpx;
  padding-right: 8rpx;
}

.brand-option,
.sugar-option {
  height: 60rpx;
  padding: 0 22rpx;
  border-radius: 18rpx;
  background: rgba(242, 242, 247, 0.86);
  border: 2rpx solid transparent;
  color: #6E6E73;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 24rpx;
  font-weight: 900;
}

.brand-option.selected,
.sugar-option.selected {
  background: rgba(255, 179, 64, 0.18);
  border-color: rgba(255, 159, 10, 0.24);
  color: #1D1D1F;
}

.brand-input {
  margin-top: 14rpx;
}

.sugar-picker {
  display: flex;
  flex-wrap: wrap;
  gap: 12rpx;
}

.add-label {
  font-size: 25rpx;
  font-weight: 900;
  color: #6E6E73;
  line-height: 1.45;
}

.add-input {
  height: 82rpx;
  border-radius: 20rpx;
  background: rgba(242, 242, 247, 0.86);
  border: 2rpx solid transparent;
  box-sizing: border-box;
  padding: 0 22rpx;
  font-size: 28rpx;
  color: #1D1D1F;
}

.cover-panel, .cover-heading, .cover-options, .scan-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
}
.cover-panel {
  background: linear-gradient(115deg, #fff0d4, #fffbf3);
  border: 1px solid #f4e4cb;
  padding: 14rpx 24rpx 14rpx 12rpx;
  border-radius: 28rpx;
  gap: 20rpx;
}
.cover-preview { width: 155rpx; height: 155rpx; overflow: hidden; border-radius: 22rpx; }
.cover-tools { flex: 1; }
.cover-heading { font-size: 28rpx; color: #49321d; font-weight: 700; margin-bottom: 14rpx; }
.photo-link { padding: 6rpx; color: #955208; font-size: 25rpx; }
.cover-options { background: #f3e9da; border-radius: 20rpx; padding: 5rpx; }
.cover-options text, .scan-row view {
  flex: 1;
  text-align: center;
  line-height: 62rpx;
  font-size: 24rpx;
  color: #735535;
  font-weight: 600;
}
.cover-options text:first-child { flex: 1.4; }
.cover-options .picked { background: white; border-radius: 16rpx; color: #39270f; box-shadow: 0 3rpx 7rpx #ad804526; }
.scan-row { gap: 16rpx; }
.scan-row view { border-radius: 20rpx; background: #fff4dc; color: #824700; line-height: 76rpx; font-size: 27rpx; }
.scan-row view + view { background: #f5f4f2; color: #544e47; }

.add-actions {
  display: flex;
  gap: 18rpx;
  margin-top: 10rpx;
}

.add-cancel,
.add-confirm {
  height: 88rpx;
  border-radius: 22rpx;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 28rpx;
  font-weight: 900;
}

.add-cancel {
  flex: 1;
  background: rgba(242, 242, 247, 0.90);
  color: #6E6E73;
}

.add-confirm {
  flex: 2;
  background: #FF9F0A;
  color: #fff;
}

.detail-overlay {
  z-index: 990;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 32rpx;
  box-sizing: border-box;
}

.detail-modal {
  width: 100%;
  max-width: 660rpx;
  background:
    linear-gradient(145deg, rgba(255, 253, 246, 0.98), rgba(255, 255, 255, 0.96));
  border-radius: 42rpx;
  padding: 26rpx 30rpx 32rpx;
  box-sizing: border-box;
  border: 1px solid rgba(176, 136, 78, 0.18);
  box-shadow: 0 28rpx 80rpx rgba(29, 29, 31, 0.22);
  transform: perspective(1100rpx) rotateY(-74deg) scale(0.62) translateY(48rpx);
  transform-origin: center center;
  opacity: 0;
  transition: transform 0.46s cubic-bezier(0.2, 0.86, 0.2, 1), opacity 0.24s ease;
}

.detail-overlay.show .detail-modal {
  transform: perspective(1100rpx) rotateY(0deg) scale(1) translateY(0);
  opacity: 1;
}

.detail-modal-header {
  display: flex;
  justify-content: flex-end;
}

.detail-body {
  display: flex;
  flex-direction: column;
  align-items: stretch;
  gap: 18rpx;
}

.detail-name {
  font-size: 44rpx;
  font-weight: 900;
  color: #1D1D1F;
  line-height: 1.25;
  text-align: center;
}

.detail-brand {
  height: 42rpx;
  padding: 0 18rpx;
  border-radius: 16rpx;
  background: rgba(255, 179, 64, 0.16);
  color: #A85F00;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: 22rpx;
  font-weight: 900;
  align-self: center;
}

.detail-desc {
  font-size: 26rpx;
  color: #6E6E73;
  text-align: center;
  line-height: 1.45;
}

.detail-options {
  display: flex;
  flex-direction: column;
  gap: 20rpx;
  margin-top: 4rpx;
}

.detail-option-group {
  display: flex;
  flex-direction: column;
  gap: 12rpx;
}

.detail-option-title {
  font-size: 24rpx;
  font-weight: 900;
  color: #6E6E73;
}

.detail-option-row {
  display: flex;
  flex-wrap: wrap;
  gap: 12rpx;
}

.detail-option {
  height: 58rpx;
  padding: 0 20rpx;
  border-radius: 18rpx;
  background: rgba(242, 242, 247, 0.86);
  border: 2rpx solid transparent;
  color: #6E6E73;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 24rpx;
  font-weight: 900;
}

.detail-option.selected {
  background: rgba(255, 179, 64, 0.18);
  border-color: rgba(255, 159, 10, 0.28);
  color: #1D1D1F;
}

.detail-custom-input {
  height: 70rpx;
  border-radius: 20rpx;
  background: rgba(242, 242, 247, 0.86);
  padding: 0 20rpx;
  box-sizing: border-box;
  font-size: 25rpx;
  color: #1D1D1F;
}

.detail-shopping-btn {
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
  margin: 24rpx 0 0;
  border-radius: 20rpx;
  background: #8A9D12;
  color: #fffdf7;
  font-size: 28rpx;
  font-weight: 700;
}

.detail-shopping-btn[disabled] {
  opacity: .65;
}

.detail-actions {
  display: flex;
  gap: 16rpx;
  margin-top: 8rpx;
}

.detail-edit-btn,
.detail-delete-btn {
  height: 84rpx;
  border-radius: 24rpx;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 28rpx;
  font-weight: 900;
}



.detail-edit-btn {
  flex: 1;
  background: rgba(242, 242, 247, 0.92);
  color: #6E6E73;
}

.detail-delete-btn {
  flex: 1;
  background: rgba(217, 87, 69, 0.10);
  color: #d95745;
}
</style>
