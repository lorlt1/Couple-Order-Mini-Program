// Specific phrases precede their ingredients, e.g. 草莓蛋糕 and 纯牛奶.
const matches = [
  ['tent', /帐篷(?!灯)|帐蓬|天幕/], ['mat', /野餐垫|野餐布|野炊垫|防潮垫|地垫|毯子|餐垫/],
  ['basket', /野餐篮|picnicbasket|提篮|篮子|野餐包/], ['chair', /椅子|折叠椅|露营椅|凳子|小板凳/],
  ['cooler', /保温箱|保冷箱|冰箱|冰桶|冰袋/], ['sleeping', /睡袋|睡垫/],
  ['suitcase', /拉杆箱|行李箱|旅行箱|行李/], ['backpack', /背包|书包|双肩包|登山包/],
  ['passport', /护照|证件|身份证|通行证|签证|驾照|驾驶证/], ['umbrella', /伞|雨具/],
  ['shades', /墨镜|太阳镜|眼镜/], ['hat', /帽子|草帽|太阳帽|遮阳帽|鸭舌帽|棒球帽/],
  ['powerbank', /充电宝|移动电源|备用电源|powerbank/], ['cable', /充电线|数据线|连接线|type-?c线|usb线/],
  ['charger', /充电器|充电头|插头|转换器|转接头|插座|插排/], ['earbuds', /耳机|airpods|headphones/],
  ['phone', /手机(?!壳|膜|支架)|iphone(?!壳)|smartphone/], ['camera', /相机|单反|拍立得|摄像机|镜头/],
  ['suncream', /防晒/], ['towel', /毛巾|浴巾|洗脸巾/],
  ['cup', /纸杯|一次性杯|一次性水杯/], ['flask', /保温杯|水杯|水壶|保温瓶|杯子/], ['boots', /鞋|靴/],
  ['shirt', /衣服|衣物|上衣|外套|t恤|短袖|换洗|衬衫|雨衣/], ['socks', /袜/],
  ['aid', /急救|医药包|药箱|创可贴|绷带/], ['mask', /口罩/],
  ['repellent', /防蚊|蚊香|驱蚊|花露水|防虫|驱虫/], ['medicine', /药品|药片|感冒药|肠胃药|晕车药|常备药|止痛药|^药$/],
  ['keys', /钥匙/], ['wallet', /钱包|现金|银行卡|零钱|信用卡/],
  ['lantern', /露营灯|营地灯|帐篷灯|煤油灯/], ['torch', /手电|照明灯/],
  ['sandwich', /三明治/], ['plates', /纸盘|盘子|餐盘|一次性盘|碟子/],
  ['fork', /餐具|碗筷|叉子|刀叉|勺子|筷子/],
  ['trash', /垃圾袋|垃圾包/], ['roll', /卷纸|卫生纸|厕纸|卷筒纸/],
  ['tissue', /抽纸|面纸|纸巾|湿巾|餐巾纸/], ['laundry', /洗衣液|洗衣粉|柔顺剂|消毒液/],
  ['dishes', /洗洁精|洗手液|洗碗液|清洁剂/], ['shampoo', /洗发|护发|沐浴/],
  ['toothbrush', /牙刷/], ['toothpaste', /牙膏/], ['sponge', /海绵|百洁布/],
  ['soap', /香皂|肥皂|洗衣皂/], ['diaper', /纸尿裤|尿不湿|拉拉裤/],
  ['battery', /电池/], ['pet', /猫粮|狗粮|犬粮|猫罐头|狗罐头/],
  ['flowers', /^(?!.*阳光玫瑰).*玫瑰|鲜花|花束|郁金香|康乃馨/], ['gift', /礼物|礼品|礼盒|惊喜/],
  ['oil', /食用油|花生油|玉米油|大豆油|调和油|橄榄油|菜籽油|香油/],
  ['soy', /酱油|生抽|老抽|蚝油|醋/], ['salt', /食盐|海盐|^盐/],
  ['cake', /蛋糕|提拉米苏|慕斯/], ['cookie', /曲奇|饼干/],
  ['croissant', /可颂|牛角包/], ['bread', /面包|吐司|土司/],
  ['chips', /薯片|薯条|虾片/], ['chocolate', /巧克力/],
  ['coffee', /咖啡|拿铁|美式|摩卡|卡布奇诺|澳白|冷萃|icedamericano/], ['boba', /奶茶|波霸|珍珠鲜奶|奶盖|杨枝甘露/],
  ['juice', /果汁|橙汁|苹果汁|椰汁|西瓜汁|柠檬汁/], ['cola', /可乐|汽水|雪碧|芬达/],
  ['water', /矿泉水|纯净水|饮用水|苏打水|瓶装水|气泡水|^水$/],
  ['tea', /茶|龙井|乌龙|普洱/], ['yogurt', /酸奶|酸牛乳|优酪乳/],
  ['cheese', /奶酪|芝士|起司/], ['milk', /牛奶|鲜奶|纯奶|牛乳|早餐奶|^奶$/],
  ['eggs', /鸡蛋|鸭蛋|鹌鹑蛋|土鸡蛋|鲜蛋|^蛋$/],
  ['avocado', /牛油果|鳄梨/], ['apple', /苹果|红富士/], ['banana', /香蕉|芭蕉/],
  ['strawberry', /草莓|strawberry/], ['orange', /橙|橘|桔|柑/], ['grapes', /葡萄|提子|阳光玫瑰/],
  ['watermelon', /西瓜/], ['blueberry', /蓝莓/], ['tomato', /西红柿|番茄|圣女果/],
  ['cucumber', /黄瓜|青瓜/], ['broccoli', /西兰花|西蓝花|花椰菜|菜花/],
  ['carrot', /胡萝卜|红萝卜/], ['potato', /土豆|马铃薯|洋芋/], ['corn', /玉米/],
  ['greens', /青菜|菠菜|小白菜|油菜|上海青|生菜|油麦菜|油菜心/],
  ['cabbage', /包菜|圆白菜|白菜|卷心菜|甘蓝|娃娃菜/], ['mushroom', /菇|菌子|口蘑/],
  ['garlic', /大蒜|蒜头|蒜瓣/], ['onion', /洋葱/], ['chili', /辣椒|小米辣|青椒|红椒/],
  ['scallion', /葱/], ['tofu', /豆腐|豆干/], ['noodles', /面条|泡面|方便面|意面|挂面|拉面/],
  ['rice', /大米|米饭|香米|糯米|粳米|^米$/], ['beef', /牛肉|牛排|肥牛|牛腩/],
  ['pork', /猪肉|五花肉|排骨|肉馅|里脊|瘦肉/], ['chicken', /鸡肉|鸡腿|鸡翅|鸡胸|整鸡/],
  ['shrimp', /虾/], ['fish', /鱼/]
]

function normalize(value) {
  return String(value || '').toLowerCase().replace(/\s+/g, '')
}

// Re-renders reuse the same names. Bound memory even while typing free text.
const stickerPaths = new Map()
export function resetStickerPaths() { stickerPaths.clear() }
export function defaultSticker(name) {
  const cached = stickerPaths.get(name)
  if (cached) return cached
  const path = matchSticker(normalize(name))
  if (stickerPaths.size >= 512) stickerPaths.clear()
  stickerPaths.set(name, path)
  return path
}

function matchSticker(text) {
  if (/工牌|门禁卡|员工证|工作证/.test(text)) return '/static/stickers/badge.svg'
  if (/电脑|macbook|laptop/.test(text)) return '/static/stickers/laptop.svg'
  const match = matches.find(([, pattern]) => pattern.test(text))
  const slug = match?.[0]
  if (slug === 'phone' || slug === 'strawberry') return '/static/miniatures/' + slug + '.png'
  if (slug === 'earbuds' && !/入耳|耳塞|airpods(?!max)/.test(text)) return '/static/miniatures/headphones.png'
  if (slug === 'coffee' && /冰美式|冰咖啡|冷萃|icedamericano/.test(text)) return '/static/miniatures/americano.png'
  return '/static/stickers/' + (match ? match[0] : 'bag') + '.png'
}

export function stickerKey(item) {
  const name = normalize(item.name).replace(/[一两二三四五六七八九十\d]+(盒|瓶|袋|包|份|斤|个|杯|箱|提|打|根|板|颗)$/, '')
  return [name, normalize(item.brand)].join('|')
}

// Keep a past purchase's own image. Reuse only for a new shopping request.
export function stickerIndex(gallery = []) {
  const byId = new Map()
  const byName = new Map()
  for (const photo of gallery) {
    byId.set(photo.id, photo.imageUrl)
    const key = stickerKey(photo)
    if (!byName.has(key)) byName.set(key, photo.imageUrl)
  }
  if (!byId.size) return item => defaultSticker(item.name)
  return item => byId.get(item.id) || (item.status !== 'done' && byName.get(stickerKey(item))) || defaultSticker(item.name)
}
