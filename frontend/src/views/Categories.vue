<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import { showConfirmDialog, showToast } from 'vant'
import api from '../api'
import { useAppStore } from '../stores/app'

// 分类管理：显示所有分类（预置 + 自建）
// 预置分类同样可改名、可删除；删除时后端会检查是否已有流水引用
const store = useAppStore()
const showNew = ref(false)
const newForm = ref({ name: '', direction: 'expense', tag: 'flexible' })

// 板块中文名（沿用 Excel 口径）
const tagNames: Record<string, string> = {
  fixed: '固定收入',
  variable: '浮动收入',
  rigid: '刚性支出',
  flexible: '弹性支出',
  earmark: '备用金计提',
  investment: '投资科目',
  mortgage: '房贷',
  loan: '贷款',
  fixedasset: '资产科目',
}

onMounted(() => {
  store.categories = []
  store.loadCategories()
})

const groups = computed(() => {
  const g: Record<string, typeof store.categories> = {}
  for (const c of store.categories) {
    const key = `${c.direction}:${c.tag}`
    ;(g[key] = g[key] || []).push(c)
  }
  // 排序：收入→支出→其他
  const order = (k: string) =>
    k.startsWith('income') ? 0 : k.startsWith('expense') ? 1 : 2
  return Object.entries(g).sort((a, b) => order(a[0]) - order(b[0]))
})

async function createCat() {
  const name = newForm.value.name.trim()
  if (!name) return showToast('请输入分类名')
  try {
    const { data } = await api.post('/categories', {
      name,
      direction: newForm.value.direction,
      tag: newForm.value.tag,
    })
    store.categories.push(data)
    showNew.value = false
    newForm.value.name = ''
    showToast('已添加')
  } catch (e: any) {
    showToast(e.response?.data?.message || '添加失败')
  }
}

// 编辑分类：与流水编辑一致的底部弹窗（改名称、图标）
const showEdit = ref(false)
const editForm = ref<{ id: string; name: string; icon: string; direction: string }>({
  id: '', name: '', icon: '', direction: 'expense',
})

// 备选图标（Vant 图标名）：覆盖常见记账场景
const iconOptions = [
  'bill-o', 'shopping-cart-o', 'cart-o', 'bag-o', 'gift-o', 'gift-card-o',
  'fork-o', 'restaurant-o', 'coffee-tavern-o', 'hotel-o', 'home-o',
  'logistics', 'car-o', 'bicycle', 'flight-o', 'train-o', 'location-o',
  'phone-o', 'chat-o',   'tv-o', 'music-o', 'game-o', 'book-o', 'study-o',
  'growth', 'chart-trending-o', 'balance-o', 'coins', 'gold-coin-o',
  'medical', 'first-aid-kit', 'baby-o', 'smile-o', 'star-o', 'flower-o',
]

function openEdit(c: any) {
  editForm.value = {
    id: c.id, name: c.name, icon: c.icon || '', direction: c.direction,
  }
  showEdit.value = true
}

async function saveEdit() {
  const f = editForm.value
  const name = f.name.trim()
  if (!name) return showToast('名称不能为空')
  try {
    await api.put(`/categories/${f.id}`, {
      name,
      icon: f.icon || undefined,
    })
    const c = store.categories.find((x) => x.id === f.id)
    if (c) {
      c.name = name
      c.icon = f.icon
    }
    showToast('已保存')
    showEdit.value = false
  } catch (e: any) {
    showToast(e.response?.data?.message || '保存失败')
  }
}

async function removeCat(c: any) {
  try {
    await showConfirmDialog({ title: '删除分类', message: `删除"${c.name}"？已有流水的分类无法删除。` })
    await api.delete(`/categories/${c.id}`)
    store.categories = store.categories.filter((x) => x.id !== c.id)
    showToast('已删除')
  } catch (e: any) {
    if (e?.response) showToast(e.response.data?.message || '删除失败')
  }
}

async function moveCat(c: any, dir: -1 | 1) {
  const g = groups.value.find(([, list]) => list.includes(c))?.[1] || []
  const arr = [...g].sort((a, b) => a.sortNo - b.sortNo)
  const idx = arr.indexOf(c)
  const swap = arr[idx + dir]
  if (!swap) return
  try {
    await Promise.all([
      api.put(`/categories/${c.id}`, { sortNo: swap.sortNo }),
      api.put(`/categories/${swap.id}`, { sortNo: c.sortNo }),
    ])
    const t = c.sortNo
    c.sortNo = swap.sortNo
    swap.sortNo = t
  } catch {
    showToast('调整失败')
  }
}
</script>

<template>
  <div class="cats-page">
    <van-nav-bar title="分类管理" left-arrow @click-left="$router.back()" />

    <div v-if="!groups.length" class="ab-card empty-cats">
      <van-icon name="apps-o" size="34" color="#c9cdd4" />
      <p>还没有分类</p>
      <span>预置分类和记账时新建的分类都会显示在这里。已有流水的分类不能删除。</span>
    </div>

    <div v-for="[key, list] in groups" :key="key" class="ab-card">
      <div class="g-title">
        {{ tagNames[key.split(':')[1]] || key }}
        <span class="g-dir">{{ key.startsWith('income') ? '收入' : '支出/其他' }}</span>
      </div>
      <van-swipe-cell v-for="c in [...list].sort((a, b) => a.sortNo - b.sortNo)" :key="c.id">
        <div class="c-row">
          <van-icon :name="c.icon || 'bill-o'" class="c-icon" />
          <span class="c-name">{{ c.name }}</span>
          <van-tag v-if="c.isBuiltin" plain size="medium">预置</van-tag>
          <span class="c-ops">
            <van-icon name="arrow-up" @click="moveCat(c, -1)" />
            <van-icon name="arrow-down" @click="moveCat(c, 1)" />
          </span>
        </div>
        <template #right>
          <van-button square type="primary" text="编辑" @click="openEdit(c)" />
          <van-button square type="danger" text="删除" @click="removeCat(c)" />
        </template>
      </van-swipe-cell>
    </div>

    <div class="add-area">
      <van-button type="primary" block round icon="plus" @click="showNew = true">
        新增分类
      </van-button>
    </div>

    <!-- 新增弹层 -->
    <van-dialog
      v-model:show="showNew"
      title="新增分类"
      show-cancel-button
      :before-close="(action: string) => { if (action === 'confirm') { createCat(); return false } return true }"
    >
      <div style="padding: 10px 4px">
        <van-field v-model="newForm.name" label="名称" placeholder="如：宠物开销" maxlength="20" />
        <van-field label="方向">
          <template #input>
            <van-radio-group v-model="newForm.direction" direction="horizontal">
              <van-radio name="expense">支出</van-radio>
              <van-radio name="income">收入</van-radio>
            </van-radio-group>
          </template>
        </van-field>
        <van-field label="板块">
          <template #input>
            <van-radio-group v-model="newForm.tag" direction="horizontal" style="flex-wrap: wrap; gap: 6px">
              <van-radio v-if="newForm.direction === 'income'" name="fixed">固定收入</van-radio>
              <van-radio v-if="newForm.direction === 'income'" name="variable">浮动收入</van-radio>
              <van-radio v-if="newForm.direction === 'expense'" name="rigid">刚性支出</van-radio>
              <van-radio v-if="newForm.direction === 'expense'" name="flexible">弹性支出</van-radio>
            </van-radio-group>
          </template>
        </van-field>
      </div>
    </van-dialog>

    <!-- 编辑分类弹层：名称/图标 -->
    <van-popup v-model:show="showEdit" position="bottom" round :style="{ maxHeight: '80%' }">
      <div class="edit-popup">
        <h4 style="margin: 2px 0 12px">编辑分类</h4>
        <van-field v-model="editForm.name" label="名称" placeholder="分类名称" maxlength="20" />
        <div class="edit-label">图标</div>
        <div class="icon-grid">
          <div
            v-for="ic in iconOptions"
            :key="ic"
            class="icon-cell"
            :class="{ on: editForm.icon === ic }"
            @click="editForm.icon = editForm.icon === ic ? '' : ic"
          >
            <van-icon :name="ic" />
          </div>
        </div>
        <div class="edit-actions">
          <van-button plain round @click="showEdit = false">取消</van-button>
          <van-button type="primary" round @click="saveEdit">保存</van-button>
        </div>
      </div>
    </van-popup>
  </div>
</template>

<style scoped>
.g-title {
  font-size: 14px;
  font-weight: 600;
  color: var(--ab-primary);
  margin-bottom: 6px;
  display: flex;
  justify-content: space-between;
  align-items: center;
}
.g-dir {
  font-size: 11px;
  color: var(--ab-text-3);
  font-weight: 400;
}
.empty-cats {
  text-align: center;
  padding: 28px 20px;
}
.empty-cats p {
  margin: 10px 0 4px;
  font-size: 15px;
  color: var(--ab-text-2);
}
.empty-cats span {
  font-size: 12px;
  color: var(--ab-text-3);
  line-height: 1.6;
}
.c-row {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 4px;
  border-bottom: 1px solid var(--ab-border);
}
.c-row:last-child {
  border-bottom: none;
}
.c-icon {
  font-size: 20px;
  color: var(--ab-primary);
}
.c-name {
  flex: 1;
  font-size: 15px;
}
.c-ops {
  display: flex;
  gap: 12px;
  color: var(--ab-text-3);
  font-size: 16px;
}
.add-area {
  padding: 12px;
}
.edit-popup {
  padding: 16px 16px 20px;
  max-height: 80vh;
  overflow-y: auto;
}
.edit-label {
  font-size: 13px;
  color: var(--ab-text-2);
  margin: 14px 0 8px;
}
.icon-grid {
  display: grid;
  grid-template-columns: repeat(8, 1fr);
  gap: 8px;
}
.icon-cell {
  height: 40px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 8px;
  background: var(--ab-bg);
  font-size: 20px;
  color: var(--ab-text-2);
  cursor: pointer;
  border: 1px solid transparent;
}
.icon-cell.on {
  color: var(--ab-primary);
  background: var(--ab-primary-light);
  border-color: var(--ab-primary);
}
.edit-actions {
  display: flex;
  gap: 10px;
  margin-top: 18px;
}
.edit-actions .van-button {
  flex: 1;
}
</style>
