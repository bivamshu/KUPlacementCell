import { supabaseAdmin } from '../config/supabase';

export type SkillRecord = {
  id: string;
  name: string;
};

export type Proficiency = 'beginner' | 'intermediate' | 'advanced';

export type StudentSkillRecord = {
  student_id: string;
  skill_id: string;
  proficiency: Proficiency | null;
};

export const skillsRepository = {
  async listAll(): Promise<SkillRecord[]> {
    const { data, error } = await supabaseAdmin.from('skills').select('*').order('name', { ascending: true });

    if (error) {
      throw error;
    }

    return data ?? [];
  },

  async findByName(name: string): Promise<SkillRecord | null> {
    const { data, error } = await supabaseAdmin.from('skills').select('*').eq('name', name).maybeSingle();

    if (error) {
      throw error;
    }

    return data;
  },

  async upsertByName(name: string): Promise<SkillRecord> {
    const { data, error } = await supabaseAdmin
      .from('skills')
      .upsert({ name }, { onConflict: 'name' })
      .select()
      .single();

    if (error) {
      throw error;
    }

    return data;
  },

  /** Replaces the student's skills, reusing existing skills regardless of letter case. */
  async replaceForStudent(studentId: string, names: string[]): Promise<void> {
    const wanted = new Map(
      names.map((name) => name.trim()).filter((name) => name && name.length <= 60).map((name) => [name.toLowerCase(), name])
    );
    const known = new Map((await this.listAll()).map((skill) => [skill.name.toLowerCase(), skill.id]));

    const skillIds: string[] = [];
    for (const [key, name] of wanted) {
      skillIds.push(known.get(key) ?? (await this.upsertByName(name)).id);
    }

    const { error: deleteError } = await supabaseAdmin.from('student_skills').delete().eq('student_id', studentId);
    if (deleteError) {
      throw deleteError;
    }

    if (skillIds.length === 0) return;

    const { error } = await supabaseAdmin
      .from('student_skills')
      .insert(skillIds.map((skillId) => ({ student_id: studentId, skill_id: skillId })));

    if (error) {
      throw error;
    }
  },

  async listForStudent(studentId: string): Promise<StudentSkillRecord[]> {
    const { data, error } = await supabaseAdmin
      .from('student_skills')
      .select('student_id, skill_id, proficiency')
      .eq('student_id', studentId);

    if (error) {
      throw error;
    }

    return data ?? [];
  },

  async listForStudentWithNames(
    studentId: string
  ): Promise<Array<StudentSkillRecord & { skill_name: string | null }>> {
    const { data, error } = await supabaseAdmin
      .from('student_skills')
      .select('student_id, skill_id, proficiency, skills(name)')
      .eq('student_id', studentId);

    if (error) {
      throw error;
    }

    return (data ?? []).map((row) => {
      const linked = row.skills as { name?: string } | { name?: string }[] | null;
      const skill = Array.isArray(linked) ? linked[0] : linked;
      return {
        student_id: row.student_id as string,
        skill_id: row.skill_id as string,
        proficiency: row.proficiency as Proficiency | null,
        skill_name: skill?.name ?? null
      };
    });
  },

  async linkStudentSkill(input: {
    studentId: string;
    skillId: string;
    proficiency?: Proficiency | null;
  }): Promise<StudentSkillRecord> {
    const { data, error } = await supabaseAdmin
      .from('student_skills')
      .upsert(
        {
          student_id: input.studentId,
          skill_id: input.skillId,
          proficiency: input.proficiency ?? null
        },
        { onConflict: 'student_id,skill_id' }
      )
      .select()
      .single();

    if (error) {
      throw error;
    }

    return data;
  },

  async unlinkStudentSkill(studentId: string, skillId: string): Promise<void> {
    const { error } = await supabaseAdmin
      .from('student_skills')
      .delete()
      .eq('student_id', studentId)
      .eq('skill_id', skillId);

    if (error) {
      throw error;
    }
  }
};
