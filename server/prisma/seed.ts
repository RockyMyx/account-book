// 预置分类：支出 23 类 + 收入 5 类（按用户 2026-12-03 确认的清单）
// 幂等：按 (name, direction) upsert，已存在则跳过，不改用户自建/改过名的科目
// 用法：node scripts/run-with-db-url.js npx ts-node prisma/seed.ts
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

// [名称, 图标] —— 图标用 Vant icon 名，前端显示不出来时回退通用账单图标
const expense: Array<[string, string]> = [
  ['餐饮', 'food-o'],
  ['交通', 'logistics'],
  ['运动', 'sports'],
  ['娱乐', 'film-o'],
  ['通讯', 'phone-o'],
  ['服饰', 'shirt-o'],
  ['住房', 'home-o'],
  ['居家', 'shop-o'],
  ['孩子', 'smile-o'],
  ['长辈', 'user-o'],
  ['社交', 'friends-o'],
  ['旅行', 'guide-o'],
  ['烟酒', 'gift-card-o'],
  ['数码', 'phone-circle-o'],
  ['汽车', 'logistics'],
  ['医疗', 'shield-o'],
  ['书籍', 'book-open'],
  ['学习', 'education-o'],
  ['礼金', 'gift-o'],
  ['礼物', 'gift-o'],
  ['办公', 'orders-o'],
  ['亲友', 'friends-o'],
  ['快递', 'send-gift-o'],
];

// 收入：工资、兼职、理财、礼金、其他
const income: Array<[string, string]> = [
  ['工资', 'balance-pay'],
  ['兼职', 'bag-o'],
  ['理财', 'chart-trending-o'],
  ['礼金', 'gift-o'],
  ['其他', 'more-o'],
];

async function main() {
  let created = 0;
  let skipped = 0;

  for (const [name, icon] of expense) {
    const existing = await prisma.category.findFirst({ where: { name, direction: 'expense' } });
    if (existing) {
      skipped++;
      continue;
    }
    await prisma.category.create({
      data: { name, icon, direction: 'expense', tag: 'flexible', sortNo: created, isBuiltin: true },
    });
    created++;
  }

  for (const [name, icon] of income) {
    const existing = await prisma.category.findFirst({ where: { name, direction: 'income' } });
    if (existing) {
      skipped++;
      continue;
    }
    await prisma.category.create({
      data: { name, icon, direction: 'income', tag: 'variable', sortNo: created, isBuiltin: true },
    });
    created++;
  }

  const total = await prisma.category.count();
  console.log(`预置完成：新建 ${created}，跳过 ${skipped}，分类总数 ${total}`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
