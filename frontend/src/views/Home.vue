<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import { showToast } from 'vant'
import api from '../api'
import VoiceInput from '../components/VoiceInput.vue'
import { useAppStore } from '../stores/app'

// 明细首页：顶部月度汇总卡 + 按日分组的流水列表 + 语音记账入口
const month = ref(new Date().toISOString().slice(0, 7))
const summary = ref<any>(null)
const byDay = ref<Record<string, any[]>>({})
const total = ref(0)
const loading = ref(false)
const showPicker = ref(false)
const showVoice = ref(false)

// 月份选择器：近 24 个月
const monthColumns = computed(() => {
  const arr: string[] = []
  const now = new Date()
  for (let i = 0; i < 24; i++) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1)
    arr.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`)
  }
  return arr
})

async function load() {
  loading.value = true
  try {
    const [s, l] = await Promise.all([
      api.get('/transactions/summary', { params: { month: month.value } }),
      api.get('/transactions', { params: { month: month.value } }),
    ])
    summary.value = s.data
    byDay.value = l.data.byDay
    total.value = l.data.total
  } finally {
    loading.value = false
  }
}
onMounted(load)

const days = computed(() => Object.keys(byDay.value).sort().reverse())

function dayOut(d: string) {
  return byDay.value[d]
    ?.filter((t) => t.type !== 'income' && t.type !== 'invest_income')
    .reduce((s, t) => s + t.amount, 0) ?? 0
}
function dayIn(d: string) {
  return byDay.value[d]
    ?.filter((t) => t.type === 'income' || t.type === 'invest_income')
    .reduce((s, t) => s + t.amount, 0) ?? 0
}
function fmt(n: number) {
  return n.toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}
function weekday(d: string) {
  return '周' + '日一二三四五六'[new Date(d + 'T00:00:00').getDay()]
}

// 左滑单元格句柄：点击右侧按钮后收起，避免停留在展开状态
const swipes = new Map<string, any>()
function setSwipe(id: string, el: any) {
  if (el) swipes.set(id, el)
  else swipes.delete(id)
}

function editTx(t: any) {
  swipes.get(t.id)?.close()
  openEdit(t)
}

async function delTx(id: string) {
  swipes.get(id)?.close()
  try {
    await api.delete(`/transactions/${id}`)
    await load()
  } catch (e: any) {
    showToast(e.response?.data?.message || '删除失败')
  }
}

// ---------- 已入账流水编辑（改金额/分类）----------
const store = useAppStore()
const showEdit = ref(false)
const editForm = ref<{ id: string; amount: string; categoryName: string; categoryId: string; direction: string }>({
  id: '', amount: '0', categoryName: '', categoryId: '', direction: 'expense',
})
const editCats = computed(() =>
  editForm.value.direction === 'income' ? store.incomeCategories : store.expenseCategories,
)

async function openEdit(t: any) {
  // 分类加载失败不应阻断弹窗：用户仍可只改金额，或稍后重试选分类
  if (!store.categories.length) {
    try {
      await store.loadCategories()
    } catch (e) {
      showToast('分类加载失败，可先修改金额')
    }
  }
  editForm.value = {
    id: t.id,
    amount: String(t.amount),
    categoryName: t.category?.name || '',
    categoryId: t.categoryId || '',
    direction: t.type === 'income' || t.type === 'invest_income' ? 'income' : 'expense',
  }
  showEdit.value = true
}

function pickEditCat(c: any) {
  editForm.value.categoryId = c.id
  editForm.value.categoryName = c.name
}

async function saveEdit() {
  const f = editForm.value
  const amount = Number(f.amount)
  if (!(amount > 0)) return showToast('金额需大于 0')
  if (!f.categoryId) return showToast('请选择分类')
  try {
    await api.put(`/transactions/${f.id}`, {
      amount,
      categoryId: f.categoryId,
    })
    showToast('已更新')
    showEdit.value = false
    await load()
  } catch (e: any) {
    showToast(e.response?.data?.message || '更新失败')
  }
}
</script>

<template>
  <div class="home">
    <!-- 月度汇总卡（Excel 利润表口径） -->
    <div class="ab-hero">
      <div class="hero-month" @click="showPicker = true">
        {{ month }} <van-icon name="arrow-down" />
      </div>
      <div class="hero-balance">
        <div class="lbl">本月结余</div>
        <div class="val ab-num">{{ fmt(summary?.balance ?? 0) }}</div>
      </div>
      <div class="hero-row">
        <div>
          <div class="lbl">收入 {{ summary?.totalIncome ? (summary.totalIncome > 0 ? (summary.fixedIncome / summary.totalIncome * 100).toFixed(0) + '%固定' : '') : '' }}</div>
          <div class="v ab-num">{{ fmt(summary?.totalIncome ?? 0) }}</div>
        </div>
        <div>
          <div class="lbl">支出</div>
          <div class="v ab-num">{{ fmt(summary?.totalExpense ?? 0) }}</div>
        </div>
        <div>
          <div class="lbl">备用金计提</div>
          <div class="v ab-num">{{ fmt(summary?.earmark ?? 0) }}</div>
        </div>
      </div>
    </div>

    <!-- 流水列表（按日分组） -->
    <van-empty v-if="!loading && total === 0" description="本月还没有记账" />
    <div v-for="d in days" :key="d" class="day-group">
      <div class="day-head">
        <span>{{ d.slice(5) }}日 · {{ weekday(d) }}</span>
        <span class="day-sum">
          <span v-if="dayIn(d)" class="ab-in">+{{ fmt(dayIn(d)) }}</span>
          <span v-if="dayOut(d)" class="ab-out" style="margin-left: 8px">−{{ fmt(dayOut(d)) }}</span>
        </span>
      </div>
      <van-swipe-cell v-for="t in byDay[d]" :key="t.id" :ref="(el: any) => setSwipe(t.id, el)">
        <div class="tx-row" @click="editTx(t)">
          <div class="tx-icon" :class="t.type === 'income' || t.type === 'invest_income' ? 'in' : 'out'">
            <van-icon :name="t.category?.icon || 'bill-o'" />
          </div>
          <div class="tx-main">
            <div class="tx-name">
              {{ t.category?.name }}
              <van-tag v-if="t.source === 'voice'" size="medium" plain type="primary">语音</van-tag>
            </div>
            <div class="tx-sub">
              {{ t.member?.name }}<template v-if="t.note"> · {{ t.note }}</template>
            </div>
          </div>
          <div class="tx-amt ab-num" :class="t.type === 'income' || t.type === 'invest_income' ? 'ab-in' : 'ab-out'">
            {{ t.type === 'income' || t.type === 'invest_income' ? '+' : '−' }}{{ fmt(t.amount) }}
          </div>
        </div>
        <template #right>
          <van-button square type="primary" text="编辑" @click="editTx(t)" />
          <van-button square type="danger" text="删除" class="del-btn" @click="delTx(t.id)" />
        </template>
      </van-swipe-cell>
    </div>

    <van-popup v-model:show="showPicker" position="bottom" round>
      <van-picker
        :columns="monthColumns.map((m) => ({ text: m, value: m }))"
        @confirm="(opt: any) => { month = opt.value || opt.text; showPicker = false; load() }"
        @cancel="showPicker = false"
      />
    </van-popup>

    <!-- 已入账流水编辑：改金额 / 分类 -->
    <van-popup v-model:show="showEdit" position="bottom" round :style="{ maxHeight: '80%' }">
      <div class="edit-popup">
        <h4 style="margin: 2px 0 12px">修改这笔账</h4>
        <van-field
          v-model="editForm.amount"
          type="number"
          label="金额"
          placeholder="输入金额"
          :min="0"
        />
        <div class="edit-label">分类</div>
        <div class="edit-cats">
          <div
            v-for="c in editCats"
            :key="c.id"
            class="edit-cat"
            :class="{ on: editForm.categoryId === c.id }"
            @click="pickEditCat(c)"
          >
            <span>{{ c.name }}</span>
          </div>
        </div>
        <div class="edit-actions">
          <van-button plain round @click="showEdit = false">取消</van-button>
          <van-button type="primary" round @click="saveEdit">保存</van-button>
        </div>
      </div>
    </van-popup>

    <!-- 悬浮语音按钮（明细页快捷入口；中央＋号仍走手动记一笔） -->
    <div class="voice-fab" @click="showVoice = true">
      <van-icon name="volume-o" />
    </div>
    <VoiceInput v-model:show="showVoice" @saved="load" />
  </div>
</template>

<style scoped>
.hero-month {
  font-size: 13px;
  opacity: 0.9;
  cursor: pointer;
}
.hero-balance {
  margin: 8px 0 4px;
}
.hero-balance .val {
  font-size: 34px;
}
.hero-balance .lbl,
.hero-row .lbl {
  font-size: 12px;
  opacity: 0.85;
}
.hero-row {
  display: flex;
  gap: 24px;
  margin-top: 10px;
}
.hero-row .v {
  font-size: 16px;
}
.day-group {
  margin-bottom: 4px;
}
.day-head {
  display: flex;
  justify-content: space-between;
  padding: 10px 16px 4px;
  font-size: 12px;
  color: var(--ab-text-3);
}
.day-sum {
  font-size: 12px;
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
.edit-cats {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
.edit-cat {
  padding: 6px 12px;
  border-radius: 16px;
  background: var(--ab-bg);
  font-size: 13px;
  color: var(--ab-text-2);
  cursor: pointer;
  border: 1px solid transparent;
}
.edit-cat.on {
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
.tx-row {
  display: flex;
  align-items: center;
  cursor: pointer;
  background: #fff;
  padding: 10px 14px;
  border-bottom: 1px solid var(--ab-border);
}
.tx-icon {
  width: 36px;
  height: 36px;
  border-radius: 10px;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 18px;
  margin-right: 10px;
}
.tx-icon.in {
  background: #ffece8;
  color: var(--ab-income);
}
.tx-icon.out {
  background: var(--ab-primary-light);
  color: var(--ab-primary);
}
.tx-main {
  flex: 1;
  min-width: 0;
}
.tx-name {
  font-size: 15px;
  color: #1f2329;
}
.tx-sub {
  font-size: 12px;
  color: var(--ab-text-3);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.tx-amt {
  font-size: 16px;
}
.del-btn {
  height: 100%;
}
.voice-fab {
  position: fixed;
  right: 16px;
  bottom: 96px;
  width: 52px;
  height: 52px;
  border-radius: 50%;
  background: linear-gradient(135deg, #1677ff, #0958d9);
  color: #fff;
  font-size: 24px;
  display: flex;
  align-items: center;
  justify-content: center;
  box-shadow: 0 6px 18px rgba(9, 88, 217, 0.4);
  z-index: 10;
  cursor: pointer;
}
</style>
