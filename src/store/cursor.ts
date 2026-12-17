import { reactive } from 'vue'

/** 全局自定义光标状态：组件（DOM 悬停）写入，NebulaCursor 读取渲染（与用户端同源） */
export const cursorState = reactive({
  /** 悬停可点击元素/功能节点 */
  active: false,
  /** 按下 */
  pressed: false,
  /** 悬停输入框：隐藏箭头显示文字插入符 */
  text: false,
})
