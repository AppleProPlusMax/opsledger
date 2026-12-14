import { createApp } from 'vue';
import ElementPlus from 'element-plus';
import 'element-plus/dist/index.css';
import zhCn from 'element-plus/es/locale/lang/zh-cn';
import {
  ArrowDown,
  ArrowRight,
  Bell,
  Box,
  CircleCheck,
  Clock,
  Coin,
  CopyDocument,
  Cpu,
  DataAnalysis,
  Download,
  Expand,
  Files,
  Fold,
  InfoFilled,
  Key,
  Loading,
  Lock,
  Menu,
  Monitor,
  Odometer,
  Plus,
  Reading,
  Refresh,
  Right,
  Search,
  Setting,
  SwitchButton,
  Tickets,
  Tools,
  TrendCharts,
  Upload,
  User,
  Warning
} from '@element-plus/icons-vue';
import App from './App.vue';
import router from './router';
import './styles/main.css';

const usedIcons = {
  ArrowDown,
  ArrowRight,
  Bell,
  Box,
  CircleCheck,
  Clock,
  Coin,
  CopyDocument,
  Cpu,
  DataAnalysis,
  Download,
  Expand,
  Files,
  Fold,
  InfoFilled,
  Key,
  Loading,
  Lock,
  Menu,
  Monitor,
  Odometer,
  Plus,
  Reading,
  Refresh,
  Right,
  Search,
  Setting,
  SwitchButton,
  Tickets,
  Tools,
  TrendCharts,
  Upload,
  User,
  Warning
};

const app = createApp(App);

for (const [key, component] of Object.entries(usedIcons)) {
  app.component(key, component);
}

app.use(ElementPlus, { locale: zhCn });
app.use(router);
app.mount('#app');
