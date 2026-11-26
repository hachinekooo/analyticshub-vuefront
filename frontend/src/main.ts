import { createApp } from 'vue'
import { createPinia } from 'pinia'
import {
  ArrowRightIcon, ArrowLeftRightIcon, BrushIcon, CheckIcon, CheckCheckIcon, CirclePlusIcon,
  EyeIcon, FolderOpenIcon, LoaderCircleIcon, MoveIcon, PencilIcon, PlusIcon, RefreshCwIcon,
  SearchIcon, SettingsIcon, TagsIcon, TicketIcon, Trash2Icon, XIcon, ChartNoAxesCombinedIcon,
} from '@lucide/vue'
import App from './App.vue'
import router from './router'
import './style.css'

const app = createApp(App)
document.title = import.meta.env.VITE_APP_TITLE || 'AnalyticsHub'
app.use(createPinia())
app.use(router)

const icons = {
  ArrowRight: ArrowRightIcon, Brush: BrushIcon, Check: CheckIcon, CirclePlus: CirclePlusIcon,
  Close: XIcon, CollectionTag: TagsIcon, Delete: Trash2Icon, Edit: PencilIcon,
  Finished: CheckCheckIcon, FolderOpened: FolderOpenIcon, Loading: LoaderCircleIcon,
  Plus: PlusIcon, Rank: MoveIcon, Refresh: RefreshCwIcon, Search: SearchIcon,
  Setting: SettingsIcon, Switch: ArrowLeftRightIcon, Tickets: TicketIcon,
  TrendCharts: ChartNoAxesCombinedIcon, View: EyeIcon,
}
for (const [name, component] of Object.entries(icons)) app.component(name, component)
app.mount('#app')
