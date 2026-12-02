import type { SupabaseClient } from '@supabase/supabase-js'
import type {
  PlannerBudgetItem,
  PlannerExpense,
  PlannerProject,
  PlannerRequest,
  PlannerTask,
  PlannerTeamMember,
} from '@/lib/planner/core'

export type PlannerTab = 'home' | 'plan' | 'budget' | 'team'

// Всё, что нужно вкладкам планера: данные проекта и способы их менять
export interface PlannerCtx {
  supabase: SupabaseClient
  project: PlannerProject
  tasks: PlannerTask[]
  items: PlannerBudgetItem[]
  expenses: PlannerExpense[]
  team: PlannerTeamMember[]
  requests: PlannerRequest[]
  setTasks: React.Dispatch<React.SetStateAction<PlannerTask[]>>
  setItems: React.Dispatch<React.SetStateAction<PlannerBudgetItem[]>>
  setExpenses: React.Dispatch<React.SetStateAction<PlannerExpense[]>>
  setTeam: React.Dispatch<React.SetStateAction<PlannerTeamMember[]>>
  toggleTask: (task: PlannerTask) => void
  goTab: (tab: PlannerTab) => void
  openSettings: () => void
  saveProject: (p: PlannerProject) => void
  fail: (e: { message?: string } | null | undefined) => void
}
