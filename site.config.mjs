// 站点配置：改这里就能换成你自己的站名、作者和域名。
export default {
  /** 站点名（页头字标、RSS 标题） */
  title: '存档点',
  /** 英文名，用在页脚与 RSS 副标题 */
  titleEn: 'Savepoint',
  /** 一句话副标题 */
  tagline: '把做过的事，连同过程一起留下来。',
  /** 用于 SEO / RSS 的描述 */
  description: '一个个人项目档案：收录平常各种项目的「留存」与「过程」。',
  author: 'liuliguang0',
  /** 部署后的正式地址（RSS、sitemap、canonical 会用到）。Altare 默认给的是 <应用名>.go.altare.global */
  url: 'https://savepoint.go.altare.global',
  lang: 'zh-CN',
  /** 年表显示哪一年；不填则取构建时的年份 */
  chartYear: 2026,
  /** 首页「最近的过程记录」显示条数 */
  recentCount: 5,
  /** 导航 */
  nav: [
    { label: '首页', href: '/' },
    { label: '项目', href: '/projects/' },
    { label: '记录', href: '/log/' },
    { label: '标签', href: '/tags/' },
    { label: '关于', href: '/about/' },
  ],
  /** RSS 输出条数 */
  feedCount: 20,
};
