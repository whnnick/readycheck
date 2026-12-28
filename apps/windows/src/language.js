"use strict";
// Bind only static labels before rendering. Provider and account text must stay untouched.
const translateShell=(()=>{
  const labels={
    "检查更新":"Check updates","显示桌面组件":"Show widget","组件置顶":"Always on top","组件样式":"Widget style",
    "聚合胶囊":"Aggregate capsule","悬浮胶囊":"Floating widget","精简卡片":"Compact card","精简":"Compact","气泡":"Capsule","详细":"Detailed","重置位置":"Reset position","登录时启动":"Launch at sign-in","底部任务栏":"Taskbar strip",
    "低额与恢复提醒":"Low and recovery alerts","保存":"Save","保存并验证":"Verify and save","取消":"Cancel",
    "Codex · 账户与权益":"Codex · Account & benefits","重新尝试":"Retry","重新登录":"Sign in again",
    "连接 Codex":"Connect Codex","断开":"Disconnect","偏好设置":"Preferences","语言":"Language",
    "关闭":"Close","刷新":"Refresh","趋势时间范围":"Usage range","Codex 配额状态与刷新控制。":"Codex quota and refresh controls."
  };
  const entries=[];
  const walker=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);
  while(walker.nextNode()){
    const node=walker.currentNode,key=node.data.trim();
    if(Object.hasOwn(labels,key)) entries.push([node,key]);
  }
  return en=>{
    document.documentElement.lang=en?"en":"zh-CN";
    for(const [node,key] of entries)node.data=en?labels[key]:key;
    for(const element of document.querySelectorAll("#alertForm input"))element.placeholder=en?"Off":"关闭";
    const widget=document.querySelector("#widgetRefreshButton");
    if(widget)widget.title=en?"Refresh":"刷新";
    const range=document.querySelector("#usageRange");
    if(range)range.setAttribute("aria-label",en?"Usage range":"趋势时间范围");
    const style=document.querySelector(".widget-style");
    if(style)style.setAttribute("aria-label",en?"Widget style":"组件样式");
  };
})();
