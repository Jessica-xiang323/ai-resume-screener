export type CandidateStatus = "passed" | "talent_pool" | "review" | "rejected";

export interface CandidateRow {
  key: string;
  name: string;
  initials: string;
  avatarColor: string;
  education: string;
  school: string;
  major: string;
  matchScore: number;
  tags: string[];
  status: CandidateStatus;
  jobTitle: string;
  phone: string;
  email: string;
  updatedAt: string;
}

export interface JobRow {
  key: string;
  title: string;
  department: string;
  city: string;
  status: "open" | "paused";
  candidates: number;
  shortlisted: number;
}

export const mockJobs: JobRow[] = [
  {
    key: "job-1",
    title: "AI 产品经理实习生",
    department: "智能产品部",
    city: "杭州",
    status: "open",
    candidates: 48,
    shortlisted: 9,
  },
  {
    key: "job-2",
    title: "大模型应用工程师",
    department: "平台研发部",
    city: "上海",
    status: "open",
    candidates: 83,
    shortlisted: 12,
  },
  {
    key: "job-3",
    title: "售前解决方案顾问",
    department: "商业化团队",
    city: "北京",
    status: "paused",
    candidates: 21,
    shortlisted: 3,
  },
];

export const mockCandidates: CandidateRow[] = [
  {
    key: "c-1",
    name: "林小满",
    initials: "林",
    avatarColor: "#3b6ff5",
    education: "本科",
    school: "江城大学",
    major: "软件工程",
    matchScore: 92,
    tags: ["AI 产品", "大模型", "Prompt 调优"],
    status: "passed",
    jobTitle: "AI 产品经理实习生",
    phone: "138-0000-0000",
    email: "lin.xiaoman@example.com",
    updatedAt: "今天 10:24",
  },
  {
    key: "c-2",
    name: "周予安",
    initials: "周",
    avatarColor: "#ff8a3d",
    education: "硕士",
    school: "南湖理工大学",
    major: "计算机技术",
    matchScore: 88,
    tags: ["大模型", "RAG", "Python"],
    status: "passed",
    jobTitle: "大模型应用工程师",
    phone: "139-0000-0000",
    email: "zhou.yuan@example.com",
    updatedAt: "今天 09:42",
  },
  {
    key: "c-3",
    name: "苏晚晴",
    initials: "苏",
    avatarColor: "#12a594",
    education: "本科",
    school: "临江大学",
    major: "市场营销",
    matchScore: 76,
    tags: ["售前", "客户方案", "数据分析"],
    status: "talent_pool",
    jobTitle: "售前解决方案顾问",
    phone: "137-0000-0000",
    email: "su.wanqing@example.com",
    updatedAt: "昨天 18:12",
  },
  {
    key: "c-4",
    name: "陈思远",
    initials: "陈",
    avatarColor: "#7c5cff",
    education: "硕士",
    school: "北岸大学",
    major: "人工智能",
    matchScore: 84,
    tags: ["算法", "评测体系", "SQL"],
    status: "review",
    jobTitle: "AI 产品经理实习生",
    phone: "136-0000-0000",
    email: "chen.siyuan@example.com",
    updatedAt: "昨天 16:30",
  },
  {
    key: "c-5",
    name: "何清和",
    initials: "何",
    avatarColor: "#e8590c",
    education: "本科",
    school: "东海理工大学",
    major: "信息管理",
    matchScore: 71,
    tags: ["产品", "用户研究", "Axure"],
    status: "review",
    jobTitle: "AI 产品经理实习生",
    phone: "135-0000-0000",
    email: "he.qinghe@example.com",
    updatedAt: "昨天 14:05",
  },
  {
    key: "c-6",
    name: "许知微",
    initials: "许",
    avatarColor: "#0b7285",
    education: "博士",
    school: "云岭大学",
    major: "数据科学",
    matchScore: 95,
    tags: ["算法", "大模型", "Python"],
    status: "passed",
    jobTitle: "大模型应用工程师",
    phone: "134-0000-0000",
    email: "xu.zhiwei@example.com",
    updatedAt: "昨天 11:20",
  },
  {
    key: "c-7",
    name: "沈默",
    initials: "沈",
    avatarColor: "#667085",
    education: "本科",
    school: "江北学院",
    major: "新闻传播",
    matchScore: 58,
    tags: ["产品", "内容运营"],
    status: "rejected",
    jobTitle: "AI 产品经理实习生",
    phone: "133-0000-0000",
    email: "shen.mo@example.com",
    updatedAt: "2 天前",
  },
  {
    key: "c-8",
    name: "顾南乔",
    initials: "顾",
    avatarColor: "#2563eb",
    education: "本科",
    school: "之江大学",
    major: "电子商务",
    matchScore: 79,
    tags: ["售前", "AI 产品", "SQL"],
    status: "passed",
    jobTitle: "售前解决方案顾问",
    phone: "132-0000-0000",
    email: "gu.nanqiao@example.com",
    updatedAt: "2 天前",
  },
  {
    key: "c-9",
    name: "陆星野",
    initials: "陆",
    avatarColor: "#f59f00",
    education: "硕士",
    school: "海城大学",
    major: "控制工程",
    matchScore: 82,
    tags: ["开发", "Go", "Python"],
    status: "talent_pool",
    jobTitle: "大模型应用工程师",
    phone: "131-0000-0000",
    email: "lu.xingye@example.com",
    updatedAt: "2 天前",
  },
  {
    key: "c-10",
    name: "梁以宁",
    initials: "梁",
    avatarColor: "#9333ea",
    education: "本科",
    school: "松湖大学",
    major: "工业设计",
    matchScore: 74,
    tags: ["产品", "AI 产品", "用户研究"],
    status: "review",
    jobTitle: "AI 产品经理实习生",
    phone: "130-0000-0000",
    email: "liang.yining@example.com",
    updatedAt: "3 天前",
  },
  {
    key: "c-11",
    name: "江砚",
    initials: "江",
    avatarColor: "#0d9488",
    education: "本科",
    school: "南山理工",
    major: "计算机科学",
    matchScore: 86,
    tags: ["开发", "大模型", "Go"],
    status: "passed",
    jobTitle: "大模型应用工程师",
    phone: "189-0000-0000",
    email: "jiang.yan@example.com",
    updatedAt: "3 天前",
  },
  {
    key: "c-12",
    name: "温言",
    initials: "温",
    avatarColor: "#db2777",
    education: "硕士",
    school: "青禾大学",
    major: "统计学",
    matchScore: 69,
    tags: ["数据分析", "SQL", "Python"],
    status: "rejected",
    jobTitle: "售前解决方案顾问",
    phone: "188-0000-0000",
    email: "wen.yan@example.com",
    updatedAt: "4 天前",
  },
];

const SURNAMES = ["林", "周", "苏", "陈", "何", "许", "沈", "顾", "陆", "梁", "江", "温", "秦", "方"];
const GIVEN = ["小满", "予安", "晚晴", "思远", "清和", "知微", "南乔", "星野", "以宁", "砚", "言", "舟", "若溪", "砚秋"];
const EDUS = ["本科", "硕士", "博士"];
const SCHOOLS = ["江城大学", "南湖理工大学", "临江大学", "北岸大学", "云岭大学", "东海理工大学"];
const MAJORS = ["软件工程", "计算机技术", "人工智能", "数据科学", "信息管理", "电子商务"];
const TAG_POOL = ["AI 产品", "大模型", "Python", "SQL", "算法", "售前", "产品", "RAG", "数据分析", "开发"];
const STATUS_POOL: CandidateStatus[] = ["passed", "review", "talent_pool", "rejected"];
const COLORS = ["#3b6ff5", "#ff8a3d", "#12a594", "#7c5cff", "#e8590c", "#0b7285"];

export function generateMockCandidates(count: number): CandidateRow[] {
  const rows: CandidateRow[] = [];
  for (let i = 0; i < count; i += 1) {
    const surname = SURNAMES[i % SURNAMES.length];
    const given = GIVEN[(i * 3 + Math.floor(i / SURNAMES.length)) % GIVEN.length];
    const name = `${surname}${given}`;
    const score = 52 + ((i * 17) % 46);
    const tagStart = i % (TAG_POOL.length - 2);
    rows.push({
      key: `gen-${i}`,
      name,
      initials: surname,
      avatarColor: COLORS[i % COLORS.length],
      education: EDUS[i % EDUS.length],
      school: SCHOOLS[i % SCHOOLS.length],
      major: MAJORS[i % MAJORS.length],
      matchScore: score,
      tags: TAG_POOL.slice(tagStart, tagStart + 3),
      status: STATUS_POOL[i % STATUS_POOL.length],
      jobTitle: mockJobs[i % mockJobs.length].title,
      phone: `13${i % 10}-0000-${String(i).padStart(4, "0")}`,
      email: `candidate${i}@example.com`,
      updatedAt: "刚刚",
    });
  }
  return rows;
}

export const PIPELINE_STEPS = [
  {
    step: "01",
    title: "硬筛规则",
    description: "按学历、年龄与工作年限快速过滤，缺失字段标记为待人工确认。",
  },
  {
    step: "02",
    title: "内容软筛",
    description: "围绕工作经历、项目、技能与业务匹配度进行证据化评分。",
  },
  {
    step: "03",
    title: "画像与人才池",
    description: "生成与岗位无关的画像标签；优秀但不匹配者进入人才池。",
  },
];
