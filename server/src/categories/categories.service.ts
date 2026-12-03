import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class CategoriesService {
  constructor(private prisma: PrismaService) {}

  // 全量科目树（按 direction + 板块 tag + sortNo 排序）
  async list() {
    const cats = await this.prisma.category.findMany({
      orderBy: [{ direction: 'desc' }, { tag: 'asc' }, { sortNo: 'asc' }],
    });
    return cats;
  }

  // 新增自定义科目
  async create(data: {
    name: string;
    direction: string;
    tag: string;
    icon?: string;
  }) {
    const exists = await this.prisma.category.findFirst({
      where: { name: data.name, direction: data.direction },
    });
    if (exists) throw new BadRequestException('该方向下科目名已存在');
    return this.prisma.category.create({ data: { ...data, isBuiltin: false } });
  }

  // 改名/图标/排序（预置科目允许改名，不允许改板块归属）
  async update(
    id: string,
    data: { name?: string; icon?: string; sortNo?: number },
  ) {
    const cat = await this.prisma.category.findUnique({ where: { id } });
    if (!cat) throw new NotFoundException('科目不存在');
    if (data.name && data.name !== cat.name) {
      const dup = await this.prisma.category.findFirst({
        where: { name: data.name, direction: cat.direction },
      });
      if (dup) throw new BadRequestException('该方向下科目名已存在');
    }
    return this.prisma.category.update({ where: { id }, data });
  }

  // 删除：只要没有被未删除的流水引用即可删（预置分类同样允许）
  async remove(id: string) {
    const cat = await this.prisma.category.findUnique({ where: { id } });
    if (!cat) throw new NotFoundException('科目不存在');

    // 外键约束要求：只要有任何流水（含软删除）引用，就不能硬删分类。
    const usedCount = await this.prisma.transaction.count({
      where: { categoryId: id },
    });
    if (usedCount > 0) {
      throw new BadRequestException(
        `该科目已有 ${usedCount} 笔流水记录，不能删除`,
      );
    }
    await this.prisma.category.delete({ where: { id } });
    return { ok: true };
  }
}
