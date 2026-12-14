<template>
  <div>
    <div class="ops-page-header">
      <div>
        <h2 class="ops-page-title">应急预案与故障排查 SOP 知识库</h2>
        <p class="ops-page-subtitle">沉淀勒索病毒应急、办公断网定位、机房 UPS 断电及常见外设排错规范</p>
      </div>
      <el-button type="primary" icon="Plus" @click="openCreate">新增 SOP 文档</el-button>
    </div>

    <div class="ops-card" style="margin-bottom: 16px">
      <div class="kb-filter">
        <el-input
          v-model="q"
          placeholder="搜索关键词（如：勒索病毒、ipconfig、UPS、投影）"
          prefix-icon="Search"
          clearable
          class="kb-search"
          @keyup.enter="loadArticles"
          @clear="loadArticles"
        />
        <el-select v-model="category" placeholder="全部分类" clearable class="kb-cat" @change="loadArticles">
          <el-option v-for="c in categories" :key="c" :label="c" :value="c" />
        </el-select>
        <el-button type="primary" plain @click="loadArticles">检索</el-button>
      </div>
    </div>

    <el-empty v-if="articles.length === 0" class="ops-card" description="未找到匹配的应急排查 SOP 文档" :image-size="72" />
    <div v-else class="kb-grid">
      <div v-for="a in articles" :key="a.id" class="ops-card kb-card">
        <div class="kb-head">
          <el-tag size="small" type="primary">{{ a.category }}</el-tag>
          <div>
            <el-button link type="info" size="small" icon="CopyDocument" @click="copyArticle(a)">复制</el-button>
            <el-button link type="primary" size="small" @click="openEdit(a)">编辑</el-button>
            <el-button link type="danger" size="small" @click="deleteArticle(a)">删除</el-button>
          </div>
        </div>
        <h3 class="kb-title">{{ a.title }}</h3>
        <p class="kb-summary">{{ a.summary }}</p>
        <pre class="kb-content">{{ a.content }}</pre>
        <div class="kb-foot">
          <div class="kb-tags">
            <span v-for="t in splitTags(a.tags)" :key="t" class="tag-chip"># {{ t }}</span>
          </div>
          <span class="kb-date">更新：{{ a.updated_at.slice(0, 10) }}</span>
        </div>
      </div>
    </div>

    <el-dialog v-model="dialogVisible" :title="editingId ? '编辑 SOP 文档' : '新增 SOP 文档'" width="600px">
      <el-form label-width="80px">
        <el-form-item label="文档标题" required>
          <el-input v-model="form.title" />
        </el-form-item>
        <el-form-item label="分类">
          <el-select v-model="form.category" style="width: 100%">
            <el-option v-for="c in categories" :key="c" :label="c" :value="c" />
          </el-select>
        </el-form-item>
        <el-form-item label="标签">
          <el-input v-model="form.tags" placeholder="逗号分隔，如：网络,DNS,排查" />
        </el-form-item>
        <el-form-item label="摘要">
          <el-input v-model="form.summary" />
        </el-form-item>
        <el-form-item label="操作步骤" required>
          <el-input v-model="form.content" type="textarea" :rows="8" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="dialogVisible = false">取消</el-button>
        <el-button type="primary" @click="saveArticle">保存</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue';
import { ElMessage, ElMessageBox } from 'element-plus';
import { apiRequest } from '@/utils/api';

interface Article {
  id: number;
  title: string;
  category: string;
  tags: string;
  summary: string;
  content: string;
  updated_at: string;
}

const categories = ['信息安全应急', '网络故障排查', '机房基础设施', '系统与数据库运维', '桌面与行政支持'];
const q = ref('');
const category = ref('');
const articles = ref<Article[]>([]);

async function loadArticles() {
  try {
    const params = new URLSearchParams();
    if (q.value) params.set('q', q.value);
    if (category.value) params.set('category', category.value);
    const res = await apiRequest<{ articles: Article[] }>(`/api/knowledge?${params.toString()}`);
    articles.value = res.articles;
  } catch (err) {
    ElMessage.error((err as Error).message);
  }
}

const dialogVisible = ref(false);
const editingId = ref<number | null>(null);
const form = reactive({
  title: '',
  category: '桌面与行政支持',
  tags: '',
  summary: '',
  content: ''
});

function openCreate() {
  editingId.value = null;
  Object.assign(form, { title: '', category: '桌面与行政支持', tags: '', summary: '', content: '' });
  dialogVisible.value = true;
}

function openEdit(a: Article) {
  editingId.value = a.id;
  Object.assign(form, {
    title: a.title,
    category: a.category,
    tags: a.tags,
    summary: a.summary,
    content: a.content
  });
  dialogVisible.value = true;
}

async function saveArticle() {
  if (!form.title.trim() || !form.content.trim()) {
    ElMessage.warning('请填写文档标题和操作步骤');
    return;
  }
  try {
    if (editingId.value) {
      await apiRequest(`/api/knowledge/${editingId.value}`, {
        method: 'PUT',
        body: JSON.stringify(form)
      });
    } else {
      await apiRequest('/api/knowledge', {
        method: 'POST',
        body: JSON.stringify(form)
      });
    }
    ElMessage.success('保存成功');
    dialogVisible.value = false;
    await loadArticles();
  } catch (err) {
    ElMessage.error((err as Error).message);
  }
}

async function deleteArticle(a: Article) {
  try {
    await ElMessageBox.confirm(`确认删除「${a.title}」吗？`, '删除确认', { type: 'warning' });
    await apiRequest(`/api/knowledge/${a.id}`, { method: 'DELETE' });
    ElMessage.success('已删除');
    await loadArticles();
  } catch (err) {
    if (err !== 'cancel' && err !== 'close') {
      ElMessage.error((err as Error).message);
    }
  }
}

function splitTags(raw: string): string[] {
  return String(raw || '')
    .split(/[,，]/)
    .map((s) => s.trim())
    .filter(Boolean);
}

async function copyArticle(a: Article) {
  try {
    await navigator.clipboard.writeText(`${a.title}\n\n${a.content}`);
    ElMessage.success('SOP 步骤已复制到剪贴板');
  } catch {
    ElMessage.warning('当前浏览器不支持自动复制，请手动复制正文');
  }
}

onMounted(loadArticles);
</script>

<style scoped>
.kb-filter {
  display: flex;
  gap: 10px;
  flex-wrap: wrap;
  align-items: center;
}
.kb-search {
  flex: 1 1 240px;
  min-width: 240px;
  max-width: 380px;
}
.kb-cat {
  width: 170px;
}

.kb-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 16px;
}

@media (max-width: 960px) {
  .kb-grid {
    grid-template-columns: 1fr;
  }
}

@media (max-width: 640px) {
  .kb-search {
    flex: 1 1 100%;
    min-width: 0;
    max-width: 100%;
  }
  .kb-cat {
    flex: 1;
    width: auto;
  }
}

.kb-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.kb-card {
  display: flex;
  flex-direction: column;
}
.kb-card:hover {
  box-shadow: var(--ops-shadow-md);
  border-color: var(--ops-border-strong);
}

.kb-title {
  margin: 12px 0 6px;
  font-size: 16.5px;
  font-weight: 650;
  letter-spacing: -0.01em;
  color: var(--ops-text);
}

.kb-summary {
  margin: 0 0 10px;
  font-size: 13px;
  color: var(--ops-muted);
}

.kb-content {
  margin: 0;
  white-space: pre-wrap;
  font-family: inherit;
  font-size: 13px;
  line-height: 1.65;
  background: #fafbfc;
  padding: 14px 16px;
  border-radius: 12px;
  border: 1px solid var(--ops-border);
  border-left: 3px solid #a5b4fc;
  color: var(--ops-text-2);
  flex: 1;
}

.kb-foot {
  margin-top: 12px;
  display: flex;
  justify-content: space-between;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  font-size: 12px;
  color: var(--ops-muted);
}
.kb-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.tag-chip {
  font-size: 11.5px;
  padding: 2px 8px;
  border-radius: 999px;
  background: var(--ops-primary-50);
  color: var(--ops-primary);
  font-weight: 500;
}
.kb-date {
  white-space: nowrap;
}
</style>
