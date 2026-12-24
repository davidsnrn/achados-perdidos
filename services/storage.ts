import { createClient } from '@supabase/supabase-js';
import CryptoJS from 'crypto-js';
import { Book, BookLoan, BookLoanStatus, FoundItem, ItemHistory, ItemStatus, LostReport, Person, PersonType, ReportStatus, User, UserLevel, Campus, CopyConfig, CopyRecord, Supply, SupplyRecord, SupplyRestock, StudentNotification, NotificationType, TeacherSchedule, TeacherAttendance, TeacherClass, TeacherPlannedAbsence, TeacherReposicao, Setor, PrinterCounterRecord, PrinterBillingConfig, PrinterRegistry, RoomBooking } from "../types";
import { Locker, LockerStatus, LoanData, LockerSchedule, LockerScheduleStatus } from "../types-armarios";
import { Material, MaterialLoan } from "../types-materiais";

// Configuração do Supabase
// NOTA DE SEGURANÇA: Utilize apenas a chave pública (anon key) aqui. Nunca a service_role.
const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL;
const SUPABASE_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY;

export const supabase = createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: {
    storage: window.localStorage,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: true
  }
});

import { DEFAULT_PASSWORD, SESSION_USER_KEY, LAST_ACTIVE_KEY, SYSTEM_CONFIG_KEY, TIMEOUT_MS } from "../constants";

export const getTodayDateString = (): string => {
  const d = new Date();
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

export const extractRawKioskCode = (fullCode?: string | null): string => {
  if (!fullCode) return '';
  const parts = fullCode.split(':');
  if (parts.length === 2) {
    const [rawCode, dateStr] = parts;
    if (dateStr === getTodayDateString()) {
      return rawCode.toUpperCase();
    }
    return ''; // Expirou na mudança de dia
  }
  // Código legado sem data: aceita no dia
  return fullCode.toUpperCase();
};

export const isKioskCodeValid = (fullCode?: string | null): boolean => {
  return extractRawKioskCode(fullCode) !== '';
};

export const formatKioskCodeWithToday = (rawCode: string): string => {
  if (!rawCode) return '';
  const cleanCode = rawCode.split(':')[0].trim().toUpperCase();
  return `${cleanCode}:${getTodayDateString()}`;
};

const buildStudentNotificationPayload = (notification: Partial<StudentNotification>) => ({
  id: notification.id || undefined,
  campus_id: notification.campus_id,
  setor_id: notification.setor_id || null,
  date: notification.date,
  time: notification.time,
  student_matricula: notification.student_matricula,
  student_name: notification.student_name,
  period: notification.period,
  class_name: notification.class_name,
  notification_type_ids: notification.notification_type_ids || [],
  notification_type_id: notification.notification_type_ids?.[0] || null, // Backward compatibility
  selected_subtypes: notification.selected_subtypes || [],
  justification: notification.justification,
  teacher_referral: notification.teacher_referral,
  teacher_name: notification.teacher_name,
  operator_id: notification.operator_id,
  operator_name: notification.operator_name,
  operator_matricula: notification.operator_matricula,
  updated_by: notification.updated_by,
  updated_by_name: notification.updated_by_name,
  updated_by_matricula: notification.updated_by_matricula,
  updated_at: notification.updated_at,
  deleted_at: notification.deleted_at,
  deleted_by: notification.deleted_by,
  deleted_by_name: notification.deleted_by_name,
  deleted_by_matricula: notification.deleted_by_matricula,
  deleted_justification: notification.deleted_justification,
  out_of_hours: notification.out_of_hours || false,
  mobile_use: notification.mobile_use || false,
  no_uniform: notification.no_uniform || false,
  no_sneakers: notification.no_sneakers || false
});

export const StorageService = {
  // Helpers
  generateId: (): string => {
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => {
      const r = crypto.getRandomValues(new Uint8Array(1))[0] % 16;
      return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
    });
  },
  hashPassword: async (pass: string): Promise<string> => {
    if (!pass) return '';
    try {
      // Use crypto-js for consistent SHA-256 hashing in all environments (HTTP/HTTPS)
      // This avoids issues where crypto.subtle is undefined in non-secure contexts
      return CryptoJS.SHA256(pass).toString(CryptoJS.enc.Hex).toLowerCase();
    } catch (e) {
      console.error("Erro ao gerar hash (crypto-js):", e);
      return '';
    }
  },


  // Campuses
  getCampuses: async (): Promise<Campus[]> => {
    const { data, error } = await supabase.from('campuses').select('*').order('name', { ascending: true });
    if (error) throw error;
    return (data || []).map(campus => {
      const rawCode = extractRawKioskCode(campus.kiosk_code);
      if (campus.kiosk_code && !rawCode) {
        supabase.from('campuses').update({ kiosk_code: null }).eq('id', campus.id).then();
        return { ...campus, kiosk_code: undefined };
      }
      return { ...campus, kiosk_code: rawCode || undefined };
    });
  },

  saveCampus: async (campus: Partial<Campus>) => {
    const { error } = await supabase.from('campuses').upsert({
      id: campus.id || undefined,
      name: campus.name,
      slug: campus.slug,
      kiosk_code: campus.kiosk_code ? formatKioskCodeWithToday(campus.kiosk_code) : null
    });
    if (error) throw error;
  },

  updateCampusKioskCode: async (campusId: string, kioskCode: string | null) => {
    const formattedCode = kioskCode ? formatKioskCodeWithToday(kioskCode) : null;
    const { error } = await supabase.from('campuses').update({ kiosk_code: formattedCode }).eq('id', campusId);
    if (error) throw error;
  },

  deleteCampus: async (id: string) => {
    const { error } = await supabase.from('campuses').delete().eq('id', id);
    if (error) throw error;
  },

  getSetores: async (campusId?: string): Promise<Setor[]> => {
    let query = supabase.from('setores').select('*').order('name', { ascending: true });
    if (campusId) query = query.eq('campus_id', campusId);
    const { data, error } = await query;
    if (error) throw error;
    return (data || []).map(setor => {
      const rawCode = extractRawKioskCode(setor.kiosk_code);
      if (setor.kiosk_code && !rawCode) {
        supabase.from('setores').update({ kiosk_code: null }).eq('id', setor.id).then();
        return { ...setor, kiosk_code: undefined };
      }
      return { ...setor, kiosk_code: rawCode || undefined };
    });
  },

  saveSetor: async (setor: Partial<Setor>) => {
    const { error } = await supabase.from('setores').upsert({
      id: setor.id || undefined,
      campus_id: setor.campus_id,
      name: setor.name,
      slug: setor.slug,
      kiosk_code: setor.kiosk_code ? formatKioskCodeWithToday(setor.kiosk_code) : null
    });
    if (error) throw error;
  },

  updateSetorKioskCode: async (setorId: string, kioskCode: string | null) => {
    const formattedCode = kioskCode ? formatKioskCodeWithToday(kioskCode) : null;
    const { error } = await supabase.from('setores').update({ kiosk_code: formattedCode }).eq('id', setorId);
    if (error) throw error;
  },

  deleteSetor: async (id: string) => {
    const { error } = await supabase.from('setores').delete().eq('id', id);
    if (error) throw error;
  },

  nullifySetorPeople: async (setorId: string) => {
    const { error } = await supabase.from('people').update({ setor_id: null }).eq('setor_id', setorId);
    if (error) throw error;
  },

  getMovePreview: async (fromSetorId: string, campusId?: string): Promise<{ table: string; count: number; label: string }[]> => {
    const tables: { table: string; label: string; pk: string }[] = [
      { table: 'lockers', label: 'Armários', pk: 'number' },
      { table: 'items', label: 'Achados - Itens', pk: 'id' },
      { table: 'reports', label: 'Achados - Relatos', pk: 'id' },
      { table: 'locker_schedules', label: 'Agendamentos de Armários', pk: 'id' },
      { table: 'books', label: 'Livros', pk: 'id' },
      { table: 'book_loans', label: 'Empréstimos de Livros', pk: 'id' },
      { table: 'materials', label: 'Materiais', pk: 'id' },
      { table: 'material_loans', label: 'Empréstimos de Materiais', pk: 'id' },
      { table: 'copy_records', label: 'Registros de Cópias', pk: 'id' },
      { table: 'supplies', label: 'Insumos (Estoque)', pk: 'id' },
      { table: 'supply_records', label: 'Registros de Insumos', pk: 'id' },
      { table: 'student_notifications', label: 'Notificações de Alunos', pk: 'id' },
      { table: 'notification_types', label: 'Tipos de Notificação', pk: 'id' },
      { table: 'users', label: 'Usuários', pk: 'id' },
      { table: 'people', label: 'Pessoas', pk: 'matricula' },
    ];
    const results: { table: string; count: number; label: string }[] = [];
    for (const { table, label, pk } of tables) {
      let query = supabase
        .from(table)
        .select(pk, { count: 'exact', head: true });
      if (fromSetorId === 'unassigned') {
        query = query.is('setor_id', null);
      } else {
        query = query.eq('setor_id', fromSetorId);
      }
      if (campusId) {
        query = query.eq('campus_id', campusId);
      }
      const { count, error } = await query;
      if (error) {
        console.warn(`Erro ao contar ${table}:`, error.message);
      } else {
        results.push({ table, count: count || 0, label });
      }
    }
    return results;
  },

  getMovePreviewItems: async (fromSetorId: string, table: string, campusId?: string): Promise<{ id: string | number; label: string; currentSetorId: string | null }[]> => {
    const pkMap: Record<string, string> = {
      items: 'id',
      reports: 'id',
      lockers: 'number',
      locker_schedules: 'id',
      books: 'id',
      book_loans: 'id',
      materials: 'id',
      material_loans: 'id',
      copy_records: 'id',
      supplies: 'id',
      supply_records: 'id',
      student_notifications: 'id',
      notification_types: 'id',
      users: 'id',
      people: 'matricula',
    };
    const selectMap: Record<string, string> = {
      items: 'id, description, campus_item_id, setor_id',
      reports: 'id, item_description, setor_id',
      lockers: 'number, location, setor_id',
      locker_schedules: 'id, locker_number, student_name, setor_id',
      books: 'id, title, setor_id',
      book_loans: 'id, person_name, setor_id',
      materials: 'id, name, code, setor_id',
      material_loans: 'id, materialName, personName, setor_id',
      copy_records: 'id, person_name, setor_id',
      supplies: 'id, name, setor_id',
      supply_records: 'id, person_name, setor_id',
      student_notifications: 'id, student_name, setor_id',
      notification_types: 'id, name, setor_id',
      users: 'id, name, matricula, setor_id',
      people: 'matricula, name, setor_id',
    };
    const columns = selectMap[table];
    const pk = pkMap[table] || 'id';
    if (!columns) return [];
    let query = supabase.from(table).select(columns);
    if (fromSetorId) {
      query = query.or(`setor_id.eq.${fromSetorId},setor_id.is.null`);
    } else {
      query = query.is('setor_id', null);
    }
    if (campusId) {
      query = query.eq('campus_id', campusId);
    }
    query = query.order(pk, { ascending: true });
    const { data, error } = await query;
    if (error) return [];
    return (data || []).map((item: any) => {
      let label = '';
      let group: string | undefined;
      const itemId = item[pk];
      switch (table) {
        case 'items': label = `#${item.campus_item_id ?? item.id} - ${item.description}`; break;
        case 'reports': label = item.item_description; break;
        case 'lockers':
          label = `Armário ${item.number}${item.location ? ` (${item.location})` : ''}`;
          if (item.location) {
            const parts = item.location.split(' - ');
            group = parts[0];
          }
          break;
        case 'locker_schedules': label = `${item.locker_number} - ${item.student_name}`; break;
        case 'books': label = item.title; break;
        case 'book_loans': label = item.person_name; break;
        case 'materials': label = item.code ? `${item.name} (${item.code})` : item.name; break;
        case 'material_loans': label = `${item.materialName} - ${item.personName}`; break;
        case 'copy_records': label = item.person_name; break;
        case 'supplies': label = item.name; break;
        case 'supply_records': label = item.person_name || 'Sem nome'; break;
        case 'student_notifications': label = item.student_name; break;
        case 'notification_types': label = item.name; break;
        case 'users': label = `${item.name} (${item.matricula})`; break;
        case 'people': label = `${item.name} (${item.matricula})`; break;
        default: label = item.id?.toString() || '';
      }
      return { id: itemId, label, currentSetorId: item.setor_id || null, group };
    });
  },

  moveSetorData: async (fromSetorId: string, toSetorId: string, selections?: { table: string; ids?: (string | number)[] }[], campusId?: string) => {
    const pkMap: Record<string, string> = {
      items: 'id',
      reports: 'id',
      lockers: 'number',
      locker_schedules: 'id',
      books: 'id',
      book_loans: 'id',
      materials: 'id',
      material_loans: 'id',
      copy_records: 'id',
      supplies: 'id',
      supply_records: 'id',
      student_notifications: 'id',
      notification_types: 'id',
      users: 'id',
      people: 'matricula',
    };
    const tablesToProcess = selections ? selections.filter(s => s.ids === undefined || s.ids.length > 0) : Object.keys(pkMap).map(t => ({ table: t }));
    const results: { table: string; count: number }[] = [];
    for (const sel of tablesToProcess) {
      const pk = pkMap[sel.table] || 'id';
      let query = supabase.from(sel.table).update({ setor_id: toSetorId }).select(pk);
      if (sel.ids) {
        query = query.in(pk, sel.ids);
      } else if (fromSetorId) {
        query = query.eq('setor_id', fromSetorId);
      } else {
        query = query.is('setor_id', null);
      }
      if (campusId && !sel.ids) {
        query = query.eq('campus_id', campusId);
      }
      const { data, error } = await query;
      if (error) {
        console.warn(`Erro ao mover dados da tabela ${sel.table}:`, error.message);
      } else {
        results.push({ table: sel.table, count: data?.length || 0 });
      }
    }
    return results;
  },

  getUsers: async (campusId?: string, setorId?: string): Promise<User[]> => {
    let allData: User[] = [];
    let from = 0;
    const limit = 1000;

    while (true) {
      let query = supabase
        .from('users')
        .select('*')
        .range(from, from + limit - 1);

      if (campusId) {
        query = query.eq('campus_id', campusId);
      }

      if (setorId) {
        query = query.eq('setor_id', setorId);
      }

      const { data, error } = await query;

      if (error) {
        console.error('Error fetching users:', error);
        break;
      }

      if (!data || data.length === 0) break;
      allData = [...allData, ...data];
      if (data.length < limit) break;
      from += limit;
    }
    return allData;
  },

  saveUser: async (user: User, actorName: string) => {
    const { data: existing } = await supabase
      .from('users')
      .select('id, name')
      .eq('matricula', user.matricula)
      .neq('id', user.id);

    if (existing && existing.length > 0) {
      throw new Error(`Erro: A matrícula '${user.matricula}' já está cadastrada para o usuário '${existing[0].name}'.`);
    }

    const dateStr = new Date().toLocaleString('pt-BR');
    const { data: currentUser } = await supabase.from('users').select('*').eq('id', user.id).single();

    if (currentUser) {
      const logMessage = `Editado por ${actorName} em ${dateStr}.`;
      const updatedLogs = [...(currentUser.logs || []), logMessage];

      let finalPassword = currentUser.password;
      if (user.password && user.password !== currentUser.password) {
        finalPassword = await StorageService.hashPassword(user.password);
      }

      const { error } = await supabase.from('users').update({
        matricula: user.matricula,
        name: user.name,
        email: user.email || `${user.matricula}@sistema.local`,
        level: user.level,
        campus_id: user.campus_id,
        setor_id: user.setor_id || null,
        permissions: user.permissions,
        password: finalPassword,
        logs: updatedLogs,
        access_logs: user.access_logs || [],
        moduleOrder: user.moduleOrder || []
      }).eq('id', user.id);

      if (error) throw error;
    } else {
      const password = user.password || DEFAULT_PASSWORD;
      const hashedPassword = await StorageService.hashPassword(password);
      const logMessage = `Criado por ${actorName} em ${dateStr} com senha padrão.`;

      // 1. Criar usuário na tabela local
      const { error } = await supabase.from('users').insert({
        id: user.id,
        matricula: user.matricula,
        name: user.name,
        email: user.email || `${user.matricula}@sistema.local`,
        password: hashedPassword,
        level: user.level,
        campus_id: user.campus_id,
        setor_id: user.setor_id || null,
        permissions: user.permissions,
        moduleOrder: user.moduleOrder || [],
        logs: [logMessage],
        access_logs: user.access_logs || []
      });

      if (error) throw error;

      // Guarda a sessão de quem está criando o usuário. O signUp do Supabase
      // autentica automaticamente o usuário recém-criado no client que o executa,
      // então precisamos garantir que a sessão do criador não seja substituída.
      const { data: { session: creatorSession } } = await supabase.auth.getSession();

      // 2. Criar usuário no Supabase Auth via API
      try {
        const authEmail = `${user.matricula}@sistema.local`;

        // Instância temporária sem persistência de sessão para não desconectar o admin atual.
        // O storageKey próprio evita compartilhar estado/chaves com o client principal.
        const tempSupabase = createClient(SUPABASE_URL, SUPABASE_KEY, {
          auth: {
            storageKey: 'sb-temp-user-creation',
            persistSession: false,
            autoRefreshToken: false,
            detectSessionInUrl: false
          }
        });

        const { error: signUpError } = await tempSupabase.auth.signUp({
          email: authEmail,
          password: password,
          options: { data: { matricula: user.matricula, name: user.name } }
        });

        if (signUpError) {
          if (signUpError.message.includes('already exists')) {
            console.log(`[SAVE USER] Auth já existe para ${user.matricula}.`);
          } else {
            console.warn(`[SAVE USER] Aviso ao criar no Auth: ${signUpError.message}`);
          }
        } else {
          console.log(`[SAVE USER] Usuário ${user.matricula} criado com sucesso no Auth.`);
        }

        // Defesa extra: se o client principal tiver assumido a sessão do novo
        // usuário por qualquer motivo, restaura a sessão de quem fez o cadastro.
        if (creatorSession) {
          const { data: { session: sessionAfterCreate } } = await supabase.auth.getSession();
          if (sessionAfterCreate?.user?.email !== creatorSession.user.email) {
            const { error: restoreError } = await supabase.auth.setSession({
              access_token: creatorSession.access_token,
              refresh_token: creatorSession.refresh_token
            });
            if (restoreError) {
              console.warn(`[SAVE USER] Não foi possível restaurar a sessão do criador: ${restoreError.message}`);
            }
          }
        }
      } catch (authEx) {
        console.error(`[SAVE USER] Exceção ao criar no Auth:`, authEx);
      }
    }
  },

  updateModuleOrder: async (userId: string, order: string[]) => {
    const { error } = await supabase
      .from('users')
      .update({ moduleOrder: order })
      .eq('id', userId);
    if (error) throw error;
  },

  deleteUser: async (id: string) => {
    await supabase.from('student_notifications').update({ operator_id: null }).eq('operator_id', id);
    await supabase.from('teacher_attendance').update({ operator_id: null }).eq('operator_id', id);
    await supabase.from('teacher_planned_absences').update({ operator_id: null }).eq('operator_id', id);
    await supabase.from('teacher_reposicoes').update({ operator_id: null }).eq('operator_id', id);
    await supabase.from('room_bookings').update({ operator_id: null }).eq('operator_id', id);
    const { error } = await supabase.from('users').delete().eq('id', id);
    if (error) throw error;
  },

  deleteAllUsers: async (currentAdminId: string, campusId?: string, setorId?: string) => {
    let userIds: string[] = [];
    let userQuery = supabase.from('users').select('id');
    if (campusId) userQuery = userQuery.eq('campus_id', campusId);
    if (setorId) userQuery = userQuery.eq('setor_id', setorId);
    const { data: users } = await userQuery;
    userIds = (users || []).map(u => u.id).filter(id => id !== currentAdminId);

    for (const uid of userIds) {
      await supabase.from('student_notifications').update({ operator_id: null }).eq('operator_id', uid);
      await supabase.from('teacher_attendance').update({ operator_id: null }).eq('operator_id', uid);
      await supabase.from('teacher_planned_absences').update({ operator_id: null }).eq('operator_id', uid);
      await supabase.from('teacher_reposicoes').update({ operator_id: null }).eq('operator_id', uid);
      await supabase.from('room_bookings').update({ operator_id: null }).eq('operator_id', uid);
    }

    let query = supabase.from('users').delete().neq('id', currentAdminId);
    if (campusId) query = query.eq('campus_id', campusId);
    if (setorId) query = query.eq('setor_id', setorId);
    const { error } = await query;
    if (error) throw error;
  },

  updateUserEmail: async (userId: string, newEmail: string): Promise<boolean> => {
    const { error } = await supabase
      .from('users')
      .update({ email: newEmail })
      .eq('id', userId);

    if (error) {
      console.error('[UPDATE EMAIL] Erro ao atualizar e-mail:', error);
      return false;
    }

    // Atualizar sessão local
    const sessionUser = sessionStorage.getItem(SESSION_USER_KEY);
    if (sessionUser) {
      const parsed = JSON.parse(sessionUser);
      if (parsed.id === userId) {
        parsed.email = newEmail;
        sessionStorage.setItem(SESSION_USER_KEY, JSON.stringify(parsed));
      }
    }

    return true;
  },

  requestPasswordReset: async (matricula: string): Promise<{ email: string; name: string; token: string } | null> => {
    const { data: user, error } = await supabase
      .from('users')
      .select('*')
      .eq('matricula', matricula.trim())
      .single();

    if (error || !user) {
      console.warn('[RESET] Usuário não encontrado:', matricula);
      return null;
    }

    if (!user.email) {
      console.warn('[RESET] Usuário sem e-mail:', matricula);
      return null;
    }

    const token = crypto.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    const expires = new Date(Date.now() + 60 * 60 * 1000).toISOString(); // 1 hora

    const { data: rpcData, error: updateError } = await supabase.rpc('request_password_reset', {
      p_matricula: matricula.trim(),
      p_token: token,
      p_expires: expires
    });

    if (updateError) {
      console.error('[RESET] Erro ao salvar token via RPC:', updateError);
      return null;
    }

    console.log('[RESET] Token gerado e salvo para:', matricula);
    return { email: user.email, name: user.name, token };
  },

  validateResetToken: async (token: string): Promise<boolean> => {
    console.log('[RESET] Validando token via RPC:', token);
    
    const { data: isValid, error } = await supabase.rpc('validate_reset_token', {
      p_token: token.trim()
    });

    if (error) {
      console.error('[RESET] Erro na validação RPC:', error);
      return false;
    }

    return !!isValid;
  },

  completePasswordReset: async (token: string, newPassword: string): Promise<boolean> => {
    const isValid = await StorageService.validateResetToken(token);
    if (!isValid) {
      console.warn('[RESET] Token inválido ou expirado');
      return false;
    }

    const hashedPassword = await StorageService.hashPassword(newPassword);

    const { data: rpcSuccess, error: updateError } = await supabase.rpc('complete_password_reset', {
      p_token: token.trim(),
      p_new_password: newPassword,
      p_hashed_password: hashedPassword
    });

    if (updateError || !rpcSuccess) {
      console.error('[RESET] Erro ao atualizar senha via RPC:', updateError);
      return false;
    }

    return true;
  },

  changePassword: async (userId: string, newPass: string, actorName: string): Promise<User | null> => {
    const { data: user } = await supabase.from('users').select('*').eq('id', userId).single();

    if (!user) {
      console.error('[CHANGE PASSWORD] Usuário não encontrado:', userId);
      return null;
    }

    const hashedPassword = await StorageService.hashPassword(newPass);
    const dateStr = new Date().toLocaleString('pt-BR');
    const log = `Senha alterada pelo próprio usuário em ${dateStr}.`;

    const { data: rpcOk, error: rpcError } = await supabase.rpc('change_user_password', {
      p_user_id: userId,
      p_hashed_password: hashedPassword,
      p_log_message: log,
      p_new_password: newPass
    });

    if (rpcError || !rpcOk) {
      console.error('[CHANGE PASSWORD] Erro via RPC:', rpcError);
      const { error: directError } = await supabase
        .from('users')
        .update({ password: hashedPassword })
        .eq('id', userId);
      if (directError) {
        console.error('[CHANGE PASSWORD] Fallback também falhou:', directError);
        return null;
      }
    }

    const updatedUser: User = {
      ...user,
      password: hashedPassword,
      logs: [...(user.logs || []), log]
    };

    const sessionUser = sessionStorage.getItem(SESSION_USER_KEY);
    if (sessionUser) {
      const parsed = JSON.parse(sessionUser);
      if (parsed.id === userId) {
        parsed.password = hashedPassword;
        sessionStorage.setItem(SESSION_USER_KEY, JSON.stringify(parsed));
      }
    }

    return updatedUser as User;
  },

  // People
  getAllPeople: async (campusId?: string, setorId?: string): Promise<Person[]> => {
    let allData: Person[] = [];
    let from = 0;
    const limit = 1000;

    while (true) {
      let query = supabase
        .from('people')
        .select('id, name, matricula, campus_id, setor_id, type, email')
        .range(from, from + limit - 1);

      if (campusId) {
        query = query.eq('campus_id', campusId);
      }

      if (setorId) {
        query = query.eq('setor_id', setorId);
      }

      const { data, error } = await query;

      if (error) {
        console.error("Erro ao buscar pessoas:", error);
        break;
      }

      if (!data || data.length === 0) break;
      allData = [...allData, ...data];
      if (data.length < limit) break;
      from += limit;
    }

    return allData;
  },

  getPeoplePaginated: async (
    page: number = 1,
    limit: number = 50,
    campusId?: string,
    type?: string,
    search?: string
  ): Promise<Person[]> => {
    const from = (page - 1) * limit;
    const to = from + limit - 1;

    let query = supabase
      .from('people')
      .select('name, matricula, campus_id, type, email, phone, document, document_type')
      .range(from, to)
      .order('name', { ascending: true });

    if (campusId) {
      query = query.eq('campus_id', campusId);
    }

    if (type && type !== 'ALL') {
      query = query.eq('type', type);
    }

    if (search && search.trim().length >= 2) {
      const tokens = search.trim().split(/\s+/).filter(t => t.length > 0);
      tokens.forEach(t => {
        if (/^\d{6,}$/.test(t)) {
          query = query.or(`matricula.eq.${t},name.ilike.%${t}%,matricula.ilike.%${t}%`);
        } else {
          query = query.or(`name.ilike.%${t}%,matricula.ilike.%${t}%`);
        }
      });
    }

    const { data, error } = await query;
    if (error) {
      console.error("Erro getPeoplePaginated:", error);
      return [];
    }
    return data || [];
  },

  getPeopleCount: async (campusId?: string, type?: string, search?: string): Promise<number> => {
    let query = supabase
      .from('people')
      .select('*', { count: 'exact', head: true });

    if (campusId) {
      query = query.eq('campus_id', campusId);
    }

    if (type && type !== 'ALL') {
      query = query.eq('type', type);
    }

    if (search && search.trim().length >= 2) {
      const tokens = search.trim().split(/\s+/).filter(t => t.length > 0);
      tokens.forEach(t => {
        if (/^\d{6,}$/.test(t)) {
          query = query.or(`matricula.eq.${t},name.ilike.%${t}%,matricula.ilike.%${t}%`);
        } else {
          query = query.or(`name.ilike.%${t}%,matricula.ilike.%${t}%`);
        }
      });
    }

    const { count, error } = await query;
    if (error) {
      console.error("Erro getPeopleCount:", error);
      return 0;
    }
    return count || 0;
  },

  searchPeople: async (query: string, limit: number = 20, campusId?: string, type?: string, setorId?: string): Promise<Person[]> => {
    if (!query || query.trim().length < 2) return [];

    const searchTerm = query.trim();
    const tokens = searchTerm.split(/\s+/).filter(t => t.length > 0);
    if (tokens.length === 0) return [];

    const norm = (text: string) => (text || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    const normalizedTokens = tokens.map(t => norm(t));

    try {
      // Coletar buscas para os tokens individuais (máx 3) e para o termo completo se houver mais de 1 palavra
      const queriesToFetch = new Set<string>();
      if (tokens.length > 1) {
        queriesToFetch.add(searchTerm);
      }
      tokens.slice(0, 3).forEach(t => queriesToFetch.add(t));

      // Buscar no banco em paralelo com limite de 1000 por consulta para não cortar resultados em câmpus grandes
      const rpcPromises = Array.from(queriesToFetch).map(qToken =>
        supabase.rpc('search_people_global', {
          p_query: qToken,
          p_limit: 1000
        })
      );

      const rpcResponses = await Promise.all(rpcPromises);
      const candidatesMap = new Map<string, Person>();

      rpcResponses.forEach(({ data, error }) => {
        if (!error && data) {
          (data as Person[]).forEach(person => {
            if (person && person.matricula && !candidatesMap.has(person.matricula)) {
              candidatesMap.set(person.matricula, person);
            }
          });
        }
      });

      if (candidatesMap.size > 0) {
        let results = Array.from(candidatesMap.values());

        // Filtrar em memória por Câmpus, Tipo, Setor e por TODOS os tokens digitados
        results = results.filter(p => {
          if (campusId && p.campus_id !== campusId) return false;
          if (type && type !== 'ALL' && p.type !== type) return false;
          if (setorId && p.setor_id !== setorId) return false;

          const nameNorm = norm(p.name);
          const matriculaNorm = norm(p.matricula);
          return normalizedTokens.every(tok => nameNorm.includes(tok) || matriculaNorm.includes(tok));
        });

        const sliced = results.slice(0, limit);

        // Enriquecer com phone: buscar por matrícula em lote
        try {
          const matriculas = sliced.map(p => p.matricula);
          const { data: phoneData } = await supabase
            .from('people')
            .select('matricula, phone')
            .in('matricula', matriculas);
          if (phoneData && phoneData.length > 0) {
            const phoneMap = new Map(phoneData.map(p => [p.matricula, p.phone]));
            sliced.forEach(p => { if (phoneMap.has(p.matricula)) p.phone = phoneMap.get(p.matricula) ?? undefined; });
          }
        } catch (_) { /* phone enrichment failed silently */ }

        return sliced;
      }
    } catch (e) {
      console.warn("Exceção ao buscar pessoas via RPC, tentando fallback direto:", e);
    }

    // Fallback original direto na tabela (com filtro por campus no banco para ser rápido e preciso)
    let supabaseQuery = supabase
      .from('people')
      .select('name, matricula, campus_id, type, email, phone, setor_id');

    if (campusId) {
      supabaseQuery = supabaseQuery.eq('campus_id', campusId);
    }

    if (type && type !== 'ALL') {
      supabaseQuery = supabaseQuery.eq('type', type);
    }

    if (setorId) {
      supabaseQuery = supabaseQuery.eq('setor_id', setorId);
    }

    if (tokens.length > 0) {
      tokens.forEach(t => {
        if (/^\d{6,}$/.test(t)) {
          supabaseQuery = supabaseQuery.or(`matricula.eq.${t},name.ilike.%${t}%,matricula.ilike.%${t}%`);
        } else {
          supabaseQuery = supabaseQuery.or(`name.ilike.%${t}%,matricula.ilike.%${t}%`);
        }
      });
    }

    const { data, error } = await supabaseQuery
      .limit(limit)
      .order('name', { ascending: true });

    if (error) {
      console.error("Erro ao pesquisar pessoas (fallback):", error);
      return [];
    }

    return data || [];
  },

  getPeopleByMatriculas: async (matriculas: string[], campusId?: string): Promise<Person[]> => {
    const unique = Array.from(new Set(matriculas.map(m => m.trim()).filter(Boolean)));
    if (unique.length === 0) return [];

    // Tenta variações de caixa para tolerar matrículas digitadas em minúsculas/maiúsculas
    const variants = Array.from(new Set([
      ...unique,
      ...unique.map(m => m.toUpperCase()),
      ...unique.map(m => m.toLowerCase())
    ]));

    try {
      let query = supabase
        .from('people')
        .select('name, matricula, campus_id, type, email, phone, setor_id')
        .in('matricula', variants);

      if (campusId) {
        query = query.eq('campus_id', campusId);
      }

      const { data, error } = await query;
      if (error) throw error;
      return data || [];
    } catch (e) {
      console.error('Erro ao buscar pessoas por matrícula:', e);
      return [];
    }
  },

  getPeople: async (): Promise<Person[]> => {
    // Keep it for backward compatibility but return empty if not absolutely needed
    // In most tabs, we should use searchPeople
    console.warn("StorageService.getPeople() is deprecated for performance reasons. Use searchPeople() or getAllPeople() instead.");
    return [];
  },

  savePerson: async (person: Person, oldMatricula?: string) => {
    if (oldMatricula && oldMatricula !== person.matricula) {
      // 1. Verificar se a nova matrícula já existe (para evitar conflito de PK)
      const { data: existing } = await supabase.from('people').select('matricula').eq('matricula', person.matricula).maybeSingle();
      if (existing) {
        throw new Error(`A matrícula '${person.matricula}' já está cadastrada para outra pessoa.`);
      }

      // 2. Atualizar a matrícula na tabela principal (PK)
      const { error: updateError } = await supabase
        .from('people')
            .update({
              matricula: person.matricula,
              name: person.name,
              type: person.type,
              campus_id: person.campus_id,
              setor_id: person.setor_id || null,
              email: person.email,
              document: person.document || null,
              document_type: person.document_type || null,
              phone: person.phone || null,
            })
            .eq('matricula', oldMatricula);

      if (updateError) throw updateError;

      // 3. Atualizar tabelas relacionadas (Mantendo integridade manual)
      // Nota: Como não são FKeys formais com ON UPDATE CASCADE, fazemos manualmente.
      const relatedTables = [
        { table: 'book_loans', col: 'person_matricula' },
        { table: 'material_loans', col: 'personMatricula' },
        { table: 'reports', col: 'person_matricula' },
        { table: 'copy_records', col: 'person_matricula' },
        { table: 'supply_records', col: 'person_matricula' },
        { table: 'locker_schedules', col: 'registration_number' }
      ];

      for (const { table, col } of relatedTables) {
        await supabase.from(table).update({ [col]: person.matricula }).eq(col, oldMatricula);
      }

      // 4. Caso especial: Lockers (JSONB)
      const { data: lockersToUpdate } = await supabase.from('lockers').select('number, campus_id, current_loan').not('current_loan', 'is', null);
      if (lockersToUpdate) {
        for (const l of lockersToUpdate) {
          if (l.current_loan?.registrationNumber === oldMatricula) {
            const updatedLoan = { ...l.current_loan, registrationNumber: person.matricula };
            await supabase.from('lockers').update({ current_loan: updatedLoan }).eq('number', l.number).eq('campus_id', l.campus_id);
          }
        }
      }
    } else {
      // Caso normal: Upsert (Cria novo ou atualiza por matrícula)
      const { error } = await supabase.from('people').upsert({
        matricula: person.matricula,
        name: person.name,
        type: person.type,
        campus_id: person.campus_id,
        setor_id: person.setor_id || null,
        email: person.email,
        document: person.document || null,
        document_type: person.document_type || null,
        phone: person.phone || null,
      }, { onConflict: 'matricula' });

      if (error) throw error;
    }
  },

  updatePersonPhone: async (matricula: string, phone: string) => {
    if (!matricula || !phone) return;
    const { error } = await supabase.from('people').update({ phone: phone.trim() }).eq('matricula', matricula);
    if (error) throw error;
  },

  deletePerson: async (matricula: string) => {
    const { error } = await supabase.from('people').delete().eq('matricula', matricula);
    if (error) throw error;
  },

  deleteAllPeople: async (campusIds?: string[] | string) => {
    // 2. Deletar as pessoas
    let query = supabase.from('people').delete().neq('matricula', 'PLACEHOLDER_QUE_NUNCA_EXISTE');

    if (Array.isArray(campusIds)) {
      if (campusIds.length > 0) {
        query = query.in('campus_id', campusIds);
      }
    } else if (typeof campusIds === 'string' && campusIds.length > 0) {
      query = query.eq('campus_id', campusIds);
    }

    const { error } = await query;
    if (error) throw error;
  },

  importPeople: async (
    people: Person[],
    onProgress?: (current: number, total: number, stepText: string) => void
  ) => {
    let totalInserted = 0;
    let totalUpdated = 0;

    if (people.length > 0) {
      const totalSteps = people.length;
      let processed = 0;
      const BATCH_SIZE = 200;

      for (let i = 0; i < people.length; i += BATCH_SIZE) {
        const batch = people.slice(i, i + BATCH_SIZE);
        const { data, error } = await supabase.rpc('import_people_bulk', {
          p_people: batch.map(p => ({
            matricula: p.matricula,
            name: p.name,
            type: p.type,
            email: p.email || null,
            campus_id: p.campus_id,
            setor_id: p.setor_id || null
          }))
        });
        if (error) {
          console.error("Erro import batch via RPC:", error);
          throw error;
        }
        if (data && data.length > 0) {
          totalInserted += data[0].inserted_count || 0;
          totalUpdated += data[0].updated_count || 0;
        }
        processed += batch.length;
        if (onProgress) {
          onProgress(
            Math.min(processed, totalSteps),
            totalSteps,
            `Salvando registros no banco de dados (${Math.min(processed, totalSteps)} de ${totalSteps})...`
          );
        }
      }

      const withExtraData = people.filter(p => p.email || p.phone);
      if (withExtraData.length > 0) {
        const CONCURRENT = 50;
        let extrasProcessed = 0;
        for (let i = 0; i < withExtraData.length; i += CONCURRENT) {
          const batch = withExtraData.slice(i, i + CONCURRENT);
          await Promise.all(batch.map(p => {
            const updatePayload: Record<string, any> = {};
            if (p.email) updatePayload.email = p.email;
            if (p.phone) updatePayload.phone = p.phone;
            return supabase
              .from('people')
              .update(updatePayload)
              .eq('matricula', p.matricula)
              .then(({ error }) => {
                if (error) console.warn(`Dados de contato não atualizados: ${p.matricula}`, error);
              });
          }));
          extrasProcessed += batch.length;
          if (onProgress) {
            onProgress(
              totalSteps,
              totalSteps,
              `Atualizando contatos (${extrasProcessed} de ${withExtraData.length})...`
            );
          }
        }
      }
    }
    return { inserted: totalInserted, updated: totalUpdated };
  },

  // Items
  getItems: async (campusId?: string, setorId?: string): Promise<FoundItem[]> => {
    let allData: any[] = [];
    let from = 0;
    const limit = 1000;

    console.log(`[GET ITEMS] campusId=${campusId ?? 'undefined'} | setorId=${setorId ?? 'undefined'}`);

    // Log da sessão atual do Supabase Auth
    try {
      const { data: { session } } = await supabase.auth.getSession();
      console.log(`[GET ITEMS] Supabase Auth session: ${session ? `user=${session.user?.email}` : 'SEM SESSÃO (anon)'}`);
    } catch (_) {}

    while (true) {
      let query = supabase
        .from('items')
        .select('*')
        .order('id', { ascending: false })
        .range(from, from + limit - 1);

      if (campusId) {
        query = query.eq('campus_id', campusId);
      }

      if (setorId) {
        query = query.or(`setor_id.eq.${setorId},setor_id.is.null`);
      }

      const { data, error } = await query;

      if (error) {
        console.error("Erro ao buscar itens:", error);
        throw error;
      }

      if (!data || data.length === 0) break;
      allData = [...allData, ...data];
      if (data.length < limit) break;
      from += limit;
    }

    return allData.map((d: any) => ({
      id: d.id,
      campusItemId: d.campus_item_id,
      description: d.description,
      detailedDescription: d.detailed_description,
      locationFound: d.location_found,
      locationStored: d.location_stored,
      dateFound: d.date_found,
      dateRegistered: d.date_registered,
      status: d.status as ItemStatus,
      returnedTo: d.returned_to,
      returnedDate: d.returned_date,
      discardType: d.discard_type,
      history: d.history,
      imageUrl: d.image_url,
      campus_id: d.campus_id,
      setor_id: d.setor_id
    }));
  },

  saveItem: async (item: FoundItem, actionDescription?: string, actorName: string = 'Sistema') => {
    const isNew = item.id === 0;
    const newHistoryEntry = {
      date: new Date().toISOString(),
      action: actionDescription || (isNew ? 'Item registrado.' : 'Item atualizado.'),
      user: actorName
    };

    let history = [];
    if (!isNew) {
      const { data } = await supabase.from('items').select('history').eq('id', item.id).single();
      history = data?.history || [];
    }
    history.push(newHistoryEntry);

    // For new items, get a campus-scoped sequential ID
    let campusItemId = item.campusItemId;
    if (isNew && item.campus_id) {
      const { data: rpcData, error: rpcError } = await supabase.rpc('get_next_campus_item_id', {
        p_campus_id: item.campus_id
      });
      if (!rpcError && rpcData) {
        campusItemId = rpcData as number;
      }
    }

    const payload = {
      description: item.description,
      detailed_description: item.detailedDescription,
      location_found: item.locationFound,
      location_stored: item.locationStored,
      date_found: item.dateFound,
      date_registered: item.dateRegistered,
      status: item.status,
      returned_to: item.returnedTo,
      returned_date: item.returnedDate,
      discard_type: item.discardType || null,
      history: history,
      image_url: item.imageUrl,
      campus_id: item.campus_id,
      setor_id: item.setor_id || null,
      ...(campusItemId !== undefined ? { campus_item_id: campusItemId } : {})
    };

    let error = null;
    if (isNew) {
      const res = await supabase.from('items').insert(payload);
      error = res.error;
    } else {
      const res = await supabase.from('items').update(payload).eq('id', item.id);
      error = res.error;
    }
    if (error) throw error;
  },

  deleteItemHistoryEntry: async (itemId: number, entryIndex: number) => {
    const { data, error: fetchError } = await supabase.from('items').select('history').eq('id', itemId).single();
    if (fetchError) throw fetchError;
    const history: ItemHistory[] = data?.history || [];
    if (entryIndex < 0 || entryIndex >= history.length) throw new Error('Índice de histórico inválido.');
    history.splice(entryIndex, 1);
    const { error: updateError } = await supabase.from('items').update({ history }).eq('id', itemId);
    if (updateError) throw updateError;
  },

  uploadItemImage: async (file: Blob): Promise<string> => {
    const fileExt = 'jpg';
    const fileName = `${Math.random().toString(36).substring(2)}_${Date.now()}.${fileExt}`;
    const filePath = `${fileName}`;

    const { error: uploadError } = await supabase.storage
      .from('found-items')
      .upload(filePath, file, {
        contentType: 'image/jpeg',
        upsert: true
      });

    if (uploadError) throw uploadError;

    const { data } = supabase.storage
      .from('found-items')
      .getPublicUrl(filePath);

    return data.publicUrl;
  },

  deleteItemImage: async (imageUrl: string) => {
    try {
      // Extrair o nome do arquivo da URL pública
      // A URL é algo como: https://[project].supabase.co/storage/v1/object/public/found-items/filename.jpg
      const urlParts = imageUrl.split('/');
      const fileName = urlParts[urlParts.length - 1];

      if (fileName) {
        const { error } = await supabase.storage
          .from('found-items')
          .remove([fileName]);

        if (error) console.warn("Erro ao deletar imagem do storage:", error);
      }
    } catch (e) {
      console.error("Erro ao processar exclusão de imagem:", e);
    }
  },

  deleteItem: async (id: number) => {
    await supabase.from('items').delete().eq('id', id);
  },

  deleteAllItems: async (campusId?: string) => {
    let query = supabase.from('items').delete().gt('id', -1);
    if (campusId) {
      query = query.eq('campus_id', campusId);
    }
    await query;
  },

  // Reports
  getReports: async (campusId?: string, setorId?: string): Promise<LostReport[]> => {
    let allData: any[] = [];
    let from = 0;
    const limit = 1000;

    while (true) {
      let query = supabase
        .from('reports')
        .select('*')
        .order('created_at', { ascending: false })
        .range(from, from + limit - 1);

      if (campusId) {
        query = query.eq('campus_id', campusId);
      }

      if (setorId) {
        query = query.or(`setor_id.eq.${setorId},setor_id.is.null`);
      }

      const { data, error } = await query;

      if (error) break;

      if (!data || data.length === 0) break;
      allData = [...allData, ...data];
      if (data.length < limit) break;
      from += limit;
    }

    return allData.map((d: any) => ({
      id: d.id,
      itemDescription: d.item_description,
      personMatricula: d.person_matricula,
      personName: d.person_name,
      whatsapp: d.whatsapp,
      email: d.email,
      status: d.status as ReportStatus,
      createdAt: d.created_at,
      history: d.history,
      campus_id: d.campus_id,
      setor_id: d.setor_id
    }));
  },

  saveReport: async (report: LostReport) => {
    const payload = {
      id: report.id,
      item_description: report.itemDescription,
      person_matricula: report.personMatricula,
      person_name: report.personName,
      whatsapp: report.whatsapp,
      email: report.email,
      status: report.status,
      created_at: report.createdAt,
      history: report.history,
      campus_id: report.campus_id,
      setor_id: report.setor_id || null
    };
    const { error } = await supabase.from('reports').upsert(payload);
    if (error) throw error;
  },

  deleteReport: async (id: string) => {
    await supabase.from('reports').delete().eq('id', id);
  },

  deleteAllReports: async (campusId?: string) => {
    let query = supabase.from('reports').delete().neq('id', '0');
    if (campusId) {
      query = query.eq('campus_id', campusId);
    }
    await query;
  },

  // Lockers
  getLockers: async (campusId?: string, setorId?: string): Promise<Locker[]> => {
    let allData: any[] = [];
    let from = 0;
    const limit = 1000;

    while (true) {
      let query = supabase
        .from('lockers')
        .select('*')
        .order('number', { ascending: true })
        .range(from, from + limit - 1);

      if (campusId) {
        query = query.eq('campus_id', campusId);
      }

      if (setorId) {
        query = query.or(`setor_id.eq.${setorId},setor_id.is.null`);
      }

      const { data, error } = await query;

      if (error) {
        console.error("Erro ao buscar armários:", error);
        throw error;
      }

      if (!data || data.length === 0) break;
      allData = [...allData, ...data];
      if (data.length < limit) break;
      from += limit;
    }

    return allData.map((d: any) => ({
      number: d.number,
      status: d.status as LockerStatus,
      currentLoan: d.current_loan,
      maintenanceRecord: d.maintenance_record,
      loanHistory: d.loan_history || [],
      maintenanceHistory: d.maintenance_history || [],
      location: d.location,
      campus_id: d.campus_id,
      setor_id: d.setor_id
    }));
  },

  saveLockers: async (lockers: Locker[]) => {
    const payload = lockers.map(l => ({
      number: l.number,
      status: l.status,
      current_loan: l.currentLoan || null,
      maintenance_record: l.maintenanceRecord || null,
      loan_history: l.loanHistory || [],
      maintenance_history: l.maintenanceHistory || [],
      location: l.location,
      campus_id: l.campus_id,
      setor_id: l.setor_id || null
    }));

    const BATCH_SIZE = 50;
    for (let i = 0; i < payload.length; i += BATCH_SIZE) {
      const batch = payload.slice(i, i + BATCH_SIZE);
      const { error } = await supabase.from('lockers').upsert(batch);
      if (error) throw error;
    }
  },

  updateSingleLocker: async (locker: Locker) => {
    const payload = {
      status: locker.status,
      current_loan: locker.currentLoan || null,
      maintenance_record: locker.maintenanceRecord || null,
      loan_history: locker.loanHistory,
      maintenance_history: locker.maintenanceHistory,
      location: locker.location,
      campus_id: locker.campus_id,
      setor_id: locker.setor_id || null
    };

    let query = supabase.from('lockers').update(payload).eq('number', locker.number);
    if (locker.campus_id) {
      query = query.eq('campus_id', locker.campus_id);
    }

    const { error } = await query;
    if (error) throw error;
  },

  clearAllLockerLoans: async (campusId?: string, setorId?: string) => {
    let query = supabase.from('lockers').select('*');
    if (campusId) {
      query = query.eq('campus_id', campusId);
    }
    if (setorId) {
      query = query.eq('setor_id', setorId);
    }
    const { data: lockers, error: fetchError } = await query;
    if (fetchError || !lockers) throw new Error("Erro ao buscar armários para limpeza.");

    if (lockers.length === 0) return;

    const updated = lockers.map(l => ({
      ...l,
      status: LockerStatus.AVAILABLE,
      current_loan: null,
      loan_history: []
    }));

    const { error: upsertError } = await supabase.from('lockers').upsert(updated);
    if (upsertError) throw upsertError;
  },

  deleteEmptyLockers: async (campusId?: string, setorId?: string) => {
    let query = supabase.from('lockers').delete().eq('status', LockerStatus.AVAILABLE);
    if (campusId) {
      query = query.eq('campus_id', campusId);
    }
    if (setorId) {
      query = query.eq('setor_id', setorId);
    }
    const { error } = await query;
    if (error) throw error;
  },

  // Locker Schedules
  getLockerSchedules: async (campusId?: string, setorId?: string): Promise<LockerSchedule[]> => {
    let query = supabase.from('locker_schedules').select('*').order('scheduled_at', { ascending: false });
    if (campusId) {
      query = query.eq('campus_id', campusId);
    }
    if (setorId) {
      query = query.eq('setor_id', setorId);
    }
    const { data, error } = await query;
    if (error) throw error;
    return (data || []).map((d: any) => ({
      id: d.id,
      lockerNumber: d.locker_number,
      lockerLocation: d.locker_location || '',
      campusId: d.campus_id,
      setor_id: d.setor_id,
      studentName: d.student_name,
      registrationNumber: d.registration_number,
      studentClass: d.student_class || '',
      scheduledBy: d.scheduled_by,
      scheduledAt: d.scheduled_at,
      observation: d.observation,
      status: d.status as LockerScheduleStatus,
      completedBy: d.completed_by,
      completedAt: d.completed_at
    }));
  },

  saveLockerSchedule: async (schedule: Omit<LockerSchedule, 'id'> & { id?: string }): Promise<LockerSchedule> => {
    const payload: any = {
      locker_number: schedule.lockerNumber,
      locker_location: schedule.lockerLocation,
      campus_id: schedule.campusId,
      setor_id: schedule.setor_id || null,
      student_name: schedule.studentName,
      registration_number: schedule.registrationNumber,
      student_class: schedule.studentClass,
      scheduled_by: schedule.scheduledBy,
      scheduled_at: schedule.scheduledAt,
      observation: schedule.observation || null,
      status: schedule.status,
      completed_by: schedule.completedBy || null,
      completed_at: schedule.completedAt || null,
      updated_at: new Date().toISOString()
    };
    if (schedule.id) payload.id = schedule.id;

    const { data, error } = await supabase.from('locker_schedules').upsert(payload).select().single();
    if (error) throw error;
    return {
      id: data.id,
      lockerNumber: data.locker_number,
      lockerLocation: data.locker_location || '',
      campusId: data.campus_id,
      setor_id: data.setor_id,
      studentName: data.student_name,
      registrationNumber: data.registration_number,
      studentClass: data.student_class || '',
      scheduledBy: data.scheduled_by,
      scheduledAt: data.scheduled_at,
      observation: data.observation,
      status: data.status as LockerScheduleStatus,
      completedBy: data.completed_by,
      completedAt: data.completed_at
    };
  },

  updateLockerScheduleStatus: async (id: string, status: LockerScheduleStatus, completedBy?: string) => {
    const payload: any = { status, updated_at: new Date().toISOString() };
    if (status === LockerScheduleStatus.COMPLETED && completedBy) {
      payload.completed_by = completedBy;
      payload.completed_at = new Date().toISOString();
    }
    const { error } = await supabase.from('locker_schedules').update(payload).eq('id', id);
    if (error) throw error;
  },

  deleteLockerSchedule: async (id: string) => {
    const { error } = await supabase.from('locker_schedules').delete().eq('id', id);
    if (error) throw error;
  },

  login: async (matricula: string, pass: string): Promise<User | null> => {
    const cleanMatricula = matricula ? matricula.trim() : '';
    const cleanPass = pass ? pass.trim() : '';
    const email = `${cleanMatricula}@sistema.local`;

    console.log(`[LOGIN] Tentando login para: ${cleanMatricula}`);

    try {
      const { data: authData, error: authError } = await supabase.auth.signInWithPassword({
        email,
        password: cleanPass
      });

      if (!authError && authData.user) {
        console.log("[LOGIN] Sucesso via Supabase Auth.");
        const { data: userData } = await supabase
          .from('users')
          .select('*')
          .eq('matricula', cleanMatricula)
          .maybeSingle();

        if (userData) {
          const dateStr = new Date().toLocaleString('pt-BR');
          const updatedAccessLogs = [dateStr, ...(userData.access_logs || [])].slice(0, 10);

          await supabase.from('users').update({
            access_logs: updatedAccessLogs
          }).eq('id', userData.id);

          return { ...userData, access_logs: updatedAccessLogs } as User;
        }

        // Auth OK mas sem registro na tabela users (ex: criado via SUAP Kiosk)
        // Criar registro básico a partir dos metadados do Auth
        console.log("[LOGIN] Auth OK mas sem registro local. Criando perfil básico...");
        const authMeta = authData.user.user_metadata || {};
        const profileName = authMeta.name || authMeta.nome || cleanMatricula;
        const dateStr = new Date().toLocaleString('pt-BR');

        const newUser: Partial<User> = {
          matricula: cleanMatricula,
          name: profileName,
          email: authData.user.email || email,
          level: UserLevel.ADMIN,
          access_logs: [dateStr],
          password: await StorageService.hashPassword(cleanPass)
        };

        const { data: createdUser } = await supabase
          .from('users')
          .insert(newUser)
          .select('*')
          .maybeSingle();

        if (createdUser) return createdUser as User;

        // Se falhar a inserção, retorna objeto temporário sem ID persistente
        return {
          id: `auth-${authData.user.id}`,
          matricula: cleanMatricula,
          name: profileName,
          email: authData.user.email || email,
          level: UserLevel.ADMIN,
          access_logs: [dateStr]
        } as User;
      }

      console.warn("[LOGIN] Auth falhou, tentando fallback legado...");

      const { data: localUser, error: localError } = await supabase
        .from('users')
        .select('*')
        .eq('matricula', cleanMatricula)
        .maybeSingle();

      if (!localError && localUser) {
        const hashed = await StorageService.hashPassword(cleanPass);
        if (hashed === localUser.password) {
          console.log("[LOGIN] Fallback OK. Migrando para Auth...");

          let authEstablished = false;

          // Tentar signUp (cria auth user se não existir)
          try {
            const { error: signUpError } = await supabase.auth.signUp({
              email,
              password: cleanPass,
              options: { data: { matricula: localUser.matricula, name: localUser.name } }
            });

            if (!signUpError) {
              console.log("[LOGIN] signUp OK.");
            }
          } catch (migreEx) {
            console.warn("[LOGIN] Falha no signUp:", migreEx);
          }

          // Tentar estabelecer sessão
          try {
            const { error: signInError } = await supabase.auth.signInWithPassword({
              email,
              password: cleanPass
            });
            if (!signInError) {
              authEstablished = true;
              console.log("[LOGIN] Sessão Auth estabelecida com sucesso!");
            } else {
              console.warn("[LOGIN] signIn falhou:", signInError.message);
            }
          } catch (sessionEx) {
            console.warn("[LOGIN] Exceção no signIn:", sessionEx);
          }

          // Se não conseguiu logar no Auth, tentar sync de senha via RPC
          if (!authEstablished && localUser.id) {
            console.log("[LOGIN] Tentando sync de senha via RPC...");
            try {
              const { error: rpcError } = await supabase.rpc('change_user_password', {
                p_user_id: localUser.id,
                p_hashed_password: localUser.password,
                p_log_message: `Sync de senha no login em ${new Date().toLocaleString('pt-BR')}.`,
                p_new_password: cleanPass
              });

              if (!rpcError) {
                console.log("[LOGIN] Sync de senha via RPC OK. Tentando signIn novamente...");
                const { error: retryError } = await supabase.auth.signInWithPassword({
                  email,
                  password: cleanPass
                });
                if (!retryError) {
                  authEstablished = true;
                  console.log("[LOGIN] Sessão Auth estabelecida após sync!");
                } else {
                  console.warn("[LOGIN] signIn ainda falhou após sync:", retryError.message);
                }
              } else {
                console.warn("[LOGIN] RPC change_user_password falhou:", rpcError.message);
              }
            } catch (rpcEx) {
              console.warn("[LOGIN] Exceção no sync via RPC:", rpcEx);
            }
          }

          const dateStr = new Date().toLocaleString('pt-BR');
          const updatedAccessLogs = [dateStr, ...(localUser.access_logs || [])].slice(0, 10);

          await supabase.from('users').update({
            access_logs: updatedAccessLogs
          }).eq('id', localUser.id);

          return { ...localUser, access_logs: updatedAccessLogs } as User;
        }
      }
    } catch (authEx) {
      console.error("[LOGIN] Exceção no Auth:", authEx);
    }

    return null;
  },


  loginSuap: async (matricula: string, pass: string): Promise<User | null | 'NOT_REGISTERED'> => {
    const cleanMatricula = matricula ? matricula.trim() : '';
    const cleanPass = pass ? pass.trim() : '';

    console.log(`[LOGIN SUAP] Tentando autenticação no SUAP para: ${cleanMatricula}`);

    try {
      // 1. POST para obter token JWT no SUAP IFRN
      const tokenRes = await fetch('https://suap.ifrn.edu.br/api/token/pair', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: cleanMatricula, password: cleanPass })
      });

      if (!tokenRes.ok) {
        console.warn('[LOGIN SUAP] Falha na autenticação no SUAP (status ' + tokenRes.status + ')');
        return null;
      }

      const tokenData = await tokenRes.json();
      const accessToken = tokenData?.access;

      if (!accessToken) {
        console.warn('[LOGIN SUAP] Token JWT não recebido do SUAP');
        return null;
      }

      console.log('[LOGIN SUAP] Token JWT do SUAP obtido com sucesso!');

      // 2. Buscar perfil detalhado diretamente na API do SUAP
      let profileName = cleanMatricula;
      let profileEmail = `${cleanMatricula}@escolar.ifrn.edu.br`;

      try {
        const userRes = await fetch('https://suap.ifrn.edu.br/api/rh/meus-dados/', {
          headers: {
            'Authorization': `Bearer ${accessToken}`,
            'Content-Type': 'application/json'
          }
        });

        if (userRes.ok) {
          const suapUser = await userRes.json();
          profileName = suapUser.nome_usual || suapUser.nome || suapUser.vinculo?.nome || cleanMatricula;
          if (suapUser.email) {
            profileEmail = suapUser.email;
          }
        }
      } catch (profileErr) {
        console.warn('[LOGIN SUAP] Não foi possível carregar perfil detalhado do SUAP:', profileErr);
      }

      // 3. Estabelecer sessão no Supabase Auth (para RLS)
      // Tenta Edge Function primeiro (usa service_role), depois fallback client-side
      let authEstablished = false;
      const authEmail = `${cleanMatricula}@sistema.local`;
      const deterministicPass = `SUAP_${cleanMatricula}_auth2025`;

      try {
        const { data: fnData, error: fnErr } = await supabase.functions.invoke('suap-auth', {
          body: { suap_token: accessToken, matricula: cleanMatricula }
        });

        if (!fnErr && fnData?.access_token) {
          await supabase.auth.setSession({
            access_token: fnData.access_token,
            refresh_token: fnData.refresh_token
          });
          authEstablished = true;
          console.log('[LOGIN SUAP] Sessão Auth via Edge Function!');
        }
      } catch (fnErr) {
        console.warn('[LOGIN SUAP] Edge Function indisponível, tentando fallback...');
      }

      if (!authEstablished) {
        const { data: suData, error: suErr } = await supabase.auth.signUp({
          email: authEmail,
          password: deterministicPass,
          options: { data: { matricula: cleanMatricula, name: profileName } }
        });

        if (!suErr && suData?.session) {
          authEstablished = true;
          console.log('[LOGIN SUAP] Sessão Auth via signUp!');
        } else if (!suErr && suData?.user && !suData.session) {
          const { error: siErr } = await supabase.auth.signInWithPassword({
            email: authEmail, password: deterministicPass
          });
          authEstablished = !siErr;
        } else if (suErr) {
          const { error: siErr } = await supabase.auth.signInWithPassword({
            email: authEmail, password: deterministicPass
          });
          authEstablished = !siErr;
        }

        if (!authEstablished) {
          console.warn('[LOGIN SUAP] Falha ao estabelecer sessão Auth. Dados como anon (podem não carregar).');
        }
      }

      // 4. Buscar o usuário na tabela local (Supabase)
      const { data: existingUser, error: findErr } = await supabase
        .from('users')
        .select('*')
        .eq('matricula', cleanMatricula)
        .maybeSingle();

      if (findErr) {
        console.warn('[LOGIN SUAP] Aviso ao consultar tabela users:', findErr);
      }

      const dateStr = new Date().toLocaleString('pt-BR');

      if (existingUser) {
        console.log('[LOGIN SUAP] Usuário encontrado localmente. Atualizando logs...');
        const updatedAccessLogs = [dateStr, ...(existingUser.access_logs || [])].slice(0, 10);
        const userLevel = existingUser.level || UserLevel.ADMIN;

        await supabase.from('users').update({
          access_logs: updatedAccessLogs,
          level: userLevel
        }).eq('id', existingUser.id);

        return { ...existingUser, level: userLevel, access_logs: updatedAccessLogs } as User;
      } else {
        console.log('[LOGIN SUAP] Usuário não encontrado na tabela local. Acesso negado.');
        return 'NOT_REGISTERED';
      }
    } catch (err) {
      console.error('[LOGIN SUAP] Erro na requisição SUAP:', err);
      return null;
    }
  },

  verifySuapCredentials: async (matricula: string, password: string): Promise<boolean> => {
    try {
      const res = await fetch('https://suap.ifrn.edu.br/api/token/pair', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: matricula, password })
      });
      return res.ok;
    } catch {
      return false;
    }
  },

  setSessionUser: (user: User) => {
    localStorage.setItem(SESSION_USER_KEY, JSON.stringify(user));
  },

  getSessionUser: async (): Promise<User | null> => {
    const { data: { session } } = await supabase.auth.getSession();

    // Nunca autenticar com a conta interna do kiosk como staff
    if (session?.user?.email === 'kiosk@sistema.local') {
      return null;
    }

    if (session?.user) {
      // Extrair matrícula do e-mail sintético (ex: 20230001@sistema.local)
      const matricula = session.user.email?.split('@')[0];
      if (matricula) {
        const { data: userData } = await supabase
          .from('users')
          .select('*')
          .eq('matricula', matricula)
          .maybeSingle();

        // SEGURANÇA: Se não houver registro local, não conceder acesso.
        // Nunca criar um usuário ADMIN automático para sessão Supabase sem cadastro.
        if (userData) return userData as User;
        return null;
      }
    }

    // Fallback para o localStorage (sessão local persistida após login bem-sucedido)
    const cached = localStorage.getItem(SESSION_USER_KEY);
    if (cached) return JSON.parse(cached);

    // Migração: verificar sessionStorage antigo
    const oldCached = sessionStorage.getItem(SESSION_USER_KEY);
    if (oldCached) {
      localStorage.setItem(SESSION_USER_KEY, oldCached);
      sessionStorage.removeItem(SESSION_USER_KEY);
      return JSON.parse(oldCached);
    }

    return null;
  },


  clearSession: async () => {
    try {
      await supabase.auth.signOut();
    } catch (e) {
      console.warn('[CLEAR] Erro no signOut do Auth:', e);
    }
    [localStorage, sessionStorage].forEach(store => {
      const keysToRemove: string[] = [];
      for (let i = 0; i < store.length; i++) {
        const key = store.key(i);
        if (key && (key.startsWith('sb-') || key === SESSION_USER_KEY || key === LAST_ACTIVE_KEY || key === 'currentSystem' || key === 'activeTab')) {
          keysToRemove.push(key);
        }
      }
      keysToRemove.forEach(k => store.removeItem(k));
    });
  },

  updateLastActive: () => {
    localStorage.setItem(LAST_ACTIVE_KEY, Date.now().toString());
  },

  isSessionExpired: async (): Promise<boolean> => {
    const lastActive = localStorage.getItem(LAST_ACTIVE_KEY);
    // Se não há registro de atividade, considerar expirado por segurança
    if (!lastActive) return true;
    return Date.now() - parseInt(lastActive, 10) > TIMEOUT_MS;
  },


  factoryReset: async (currentAdminId: string) => {
    const { error } = await supabase.rpc('admin_reset_db');
    if (error) {
      await StorageService.deleteAllItems();
      await StorageService.deleteAllReports();
      await StorageService.deleteAllPeople();
    }
    await StorageService.deleteAllUsers(currentAdminId);
    localStorage.clear();
    sessionStorage.clear();
  },

  // Books
  getBooks: async (campusId?: string, setorId?: string): Promise<Book[]> => {
    let allData: Book[] = [];
    let from = 0;
    const limit = 1000;

    while (true) {
      let query = supabase
        .from('books')
        .select('*')
        .order('title', { ascending: true })
        .range(from, from + limit - 1);

      if (campusId) {
        query = query.eq('campus_id', campusId);
      }
      if (setorId) {
        query = query.or(`setor_id.eq.${setorId},setor_id.is.null`);
      }

      const { data, error } = await query;

      if (error) break;
      if (!data || data.length === 0) break;
      allData = [...allData, ...data];
      if (data.length < limit) break;
      from += limit;
    }
    return allData;
  },

  saveBook: async (book: Book) => {
    const { error } = await supabase.from('books').upsert({
      id: book.id,
      edition: book.edition,
      code: book.code,
      area: book.area,
      title: book.title,
      series: book.series,
      publisher: book.publisher,
      quantity: book.quantity,
      campus_id: book.campus_id,
      setor_id: book.setor_id || null
    });

    if (error) throw error;
  },

  deleteBook: async (id: string) => {
    await supabase.from('books').delete().eq('id', id);
  },

  deleteAllBooks: async (campusId?: string) => {
    let query = supabase.from('books').delete().neq('id', '0');
    if (campusId) {
      query = query.eq('campus_id', campusId);
    }
    await query;
  },

  // Book Loans
  getBookLoans: async (campusId?: string, setorId?: string): Promise<BookLoan[]> => {
    let allData: any[] = [];
    let from = 0;
    const limit = 1000;

    while (true) {
      let query = supabase
        .from('book_loans')
        .select('*')
        .order('loan_date', { ascending: false })
        .range(from, from + limit - 1);

      if (campusId) {
        query = query.eq('campus_id', campusId);
      }
      if (setorId) {
        query = query.eq('setor_id', setorId);
      }

      const { data, error } = await query;

      if (error) {
        console.error("Erro getBookLoans:", error);
        break;
      }
      if (!data || data.length === 0) break;
      allData = [...allData, ...data];
      if (data.length < limit) break;
      from += limit;
    }

    // Manual join to get PersonType
    const matriculasIdList = Array.from(new Set(allData.map(d => d.person_matricula).filter(Boolean)));
    const peopleMap: Record<string, string> = {};
    if (matriculasIdList.length > 0) {
      const { data: pData } = await supabase.from('people').select('matricula, type').in('matricula', matriculasIdList);
      if (pData) {
        pData.forEach(p => peopleMap[p.matricula] = p.type);
      }
    }

    return allData.map((d: any) => ({
      id: d.id,
      personName: d.person_name,
      personMatricula: d.person_matricula,
      personType: peopleMap[d.person_matricula] as PersonType,
      books: d.books,
      loanedBy: d.loaned_by,
      loanDate: d.loan_date,
      status: d.status as BookLoanStatus,
      returnDate: d.return_date,
      observation: d.observation,
      history: d.history,
      campus_id: d.campus_id,
      setor_id: d.setor_id
    }));
  },

  saveBookLoan: async (loan: BookLoan) => {
    const payload = {
      id: loan.id,
      person_name: loan.personName,
      person_matricula: loan.personMatricula,
      books: loan.books,
      loaned_by: loan.loanedBy,
      loan_date: loan.loanDate,
      status: loan.status,
      return_date: loan.returnDate,
      observation: loan.observation,
      history: loan.history || [],
      campus_id: loan.campus_id,
      setor_id: loan.setor_id || null
    };
    const { error } = await supabase.from('book_loans').upsert(payload);
    if (error) throw error;
  },

  deleteBookLoan: async (loanId: string) => {
    const { error } = await supabase
      .from('book_loans')
      .delete()
      .eq('id', loanId);
    if (error) throw error;
  },

  // Materials
  getMaterials: async (campusId?: string, setorId?: string): Promise<Material[]> => {
    let allData: Material[] = [];
    let from = 0;
    const limit = 1000;

    while (true) {
      let query = supabase
        .from('materials')
        .select('id, code, name, createdAt, campus_id, setor_id')
        .order('name', { ascending: true })
        .range(from, from + limit - 1);

      if (campusId) {
        query = query.eq('campus_id', campusId);
      }
      if (setorId) {
        query = query.eq('setor_id', setorId);
      }

      const { data, error } = await query;

      if (error) {
        console.warn('[getMaterials] Erro na consulta:', error);
        break;
      }
      if (!data || data.length === 0) break;
      allData = [...allData, ...data];
      if (data.length < limit) break;
      from += limit;
    }
    return allData;
  },

  saveMaterial: async (material: Material) => {
    const { error } = await supabase.from('materials').upsert({
      id: material.id,
      code: material.code,
      name: material.name,
      createdAt: material.createdAt,
      campus_id: material.campus_id,
      setor_id: material.setor_id || null
    });

    if (error) throw error;
  },

  saveMaterialsBulk: async (materials: Material[]) => {
    const { error } = await supabase.from('materials').insert(materials.map(m => ({
      id: m.id,
      code: m.code,
      name: m.name,
      createdAt: m.createdAt,
      campus_id: m.campus_id,
      setor_id: m.setor_id || null
    })));
    if (error) throw error;
  },

  getMaxMaterialCode: async (prefix?: string): Promise<string | null> => {
    let query = supabase
      .from('materials')
      .select('code')
      .order('code', { ascending: false })
      .limit(1);

    if (prefix) {
      query = query.like('code', `${prefix}%`);
    }

    const { data, error } = await query;

    if (error || !data || data.length === 0) return null;
    return data[0].code;
  },

  deleteMaterial: async (id: string) => {
    await StorageService.deleteMaterialsBulk([id]);
  },

  deleteMaterialsBulk: async (ids: string[]) => {
    // 1. Marcar empréstimos como DELETED apenas se estiverem ACTIVE (PENDENTES)
    // Se já foi DEVOLVIDO, não deve ser alterado.
    const { data: updatedLoans, error: loanError } = await supabase
      .from('material_loans')
      .update({
        status: 'DELETED',
        returnDate: new Date().toISOString()
      })
      .in('materialId', ids)
      .eq('status', 'ACTIVE')
      .select();

    if (loanError) {
      console.error('Erro ao atualizar empréstimos:', loanError);
      throw new Error(`Erro ao atualizar empréstimos: ${loanError.message}`);
    }

    if (updatedLoans) {
      console.log(`${updatedLoans.length} registros de empréstimo marcados como DELETADOS.`);
    }

    // 2. Deletar os materiais
    const { error } = await supabase.from('materials').delete().in('id', ids);
    if (error) throw error;
  },

  deleteAllMaterials: async (campusId?: string) => {
    let query = supabase.from('materials').delete().neq('id', '0');
    if (campusId) {
      query = query.eq('campus_id', campusId);
    }
    await query;
  },

  // Material Loans
  // activeOnly: usado pelo autoatendimento, que só precisa dos empréstimos em aberto.
  // Evita baixar o histórico inteiro de empréstimos a cada atualização (egress).
  getMaterialLoans: async (campusId?: string, setorId?: string, options: { activeOnly?: boolean } = {}): Promise<MaterialLoan[]> => {
    let allData: any[] = [];
    let from = 0;
    const limit = 1000;

    while (true) {
      let query = supabase
        .from('material_loans')
        .select('id, materialId, materialName, materialCode, personName, personMatricula, personEmail, loanDate, returnDate, observation, status, loanedBy, returnedBy, campus_id, setor_id')
        .order('loanDate', { ascending: false })
        .range(from, from + limit - 1);

      if (campusId) {
        query = query.eq('campus_id', campusId);
      }
      if (setorId) {
        query = query.eq('setor_id', setorId);
      }
      if (options.activeOnly) {
        query = query.in('status', ['ACTIVE', 'PENDING_RETURN']);
      }

      const { data, error } = await query;

      if (error) {
        console.warn('[getMaterialLoans] Erro na consulta:', error);
        break;
      }
      if (!data || data.length === 0) break;
      allData = [...allData, ...data];
      if (data.length < limit) break;
      from += limit;
    }

    return allData.map((d: any) => ({
      id: d.id,
      materialId: d.materialId,
      materialName: d.materialName,
      materialCode: d.materialCode,
      personName: d.personName,
      personMatricula: d.personMatricula,
      personEmail: d.personEmail,
      loanDate: d.loanDate,
      returnDate: d.returnDate,
      observation: d.observation,
      status: d.status,
      loanedBy: d.loanedBy,
      returnedBy: d.returnedBy,
      campus_id: d.campus_id,
      setor_id: d.setor_id,
    }));
  },

  saveMaterialLoan: async (loan: MaterialLoan) => {
    const payload = {
      id: loan.id,
      materialId: loan.materialId,
      materialName: loan.materialName,
      materialCode: loan.materialCode,
      personName: loan.personName,
      personMatricula: loan.personMatricula,
      personEmail: loan.personEmail,
      loanDate: loan.loanDate,
      returnDate: loan.returnDate,
      observation: loan.observation,
      status: loan.status,
      loanedBy: loan.loanedBy,
      returnedBy: loan.returnedBy,
      campus_id: loan.campus_id,
      setor_id: loan.setor_id || null
    };
    const { error } = await supabase.from('material_loans').upsert(payload);
    if (error) throw error;
  },

  createMaterialLoan: async (loan: Omit<MaterialLoan, 'id'>) => {
    const { error } = await supabase.from('material_loans').insert({
      id: StorageService.generateId(),
      materialId: loan.materialId,
      materialName: loan.materialName,
      materialCode: loan.materialCode,
      personName: loan.personName,
      personMatricula: loan.personMatricula,
      personEmail: loan.personEmail,
      loanDate: loan.loanDate,
      returnDate: loan.returnDate,
      observation: loan.observation,
      status: loan.status,
      loanedBy: loan.loanedBy,
      returnedBy: loan.returnedBy,
      campus_id: loan.campus_id,
      setor_id: loan.setor_id || null
    });
    if (error) throw error;
  },

  createMaterialLoansBulk: async (loans: Omit<MaterialLoan, 'id'>[]) => {
    const payloads = loans.map(loan => ({
      id: StorageService.generateId(),
      materialId: loan.materialId,
      materialName: loan.materialName,
      materialCode: loan.materialCode,
      personName: loan.personName,
      personMatricula: loan.personMatricula,
      personEmail: loan.personEmail,
      loanDate: loan.loanDate,
      returnDate: loan.returnDate,
      observation: loan.observation,
      status: loan.status,
      loanedBy: loan.loanedBy,
      returnedBy: loan.returnedBy,
      campus_id: loan.campus_id,
      setor_id: loan.setor_id || null
    }));
    const { error } = await supabase.from('material_loans').insert(payloads);
    if (error) throw error;
  },

  returnMaterialLoan: async (loanId: string, operatorName: string) => {
    const { data: existing } = await supabase
      .from('material_loans')
      .select('returnedBy')
      .eq('id', loanId)
      .single();

    const previous = existing?.returnedBy || '';
    const newReturnedBy = previous
      ? `${previous} | Confirmado por ${operatorName}`
      : operatorName;

    const { error } = await supabase
      .from('material_loans')
      .update({
        status: 'RETURNED',
        returnDate: new Date().toISOString(),
        returnedBy: newReturnedBy
      })
      .eq('id', loanId);

    if (error) throw error;
  },

  requestSelfServiceReturn: async (loanId: string, returnedByInfo: string) => {
    const { error } = await supabase
      .from('material_loans')
      .update({
        status: 'PENDING_RETURN',
        returnedBy: `Autoatendimento: ${returnedByInfo}`
      })
      .eq('id', loanId);

    if (error) throw error;
  },

  requestSelfServiceReturnsBulk: async (loanIds: string[], returnedByInfo: string) => {
    const { error } = await supabase
      .from('material_loans')
      .update({
        status: 'PENDING_RETURN',
        returnedBy: `Autoatendimento: ${returnedByInfo}`
      })
      .in('id', loanIds);

    if (error) throw error;
  },

  returnMaterialLoansBulk: async (loanIds: string[], operatorName: string) => {
    const { error } = await supabase
      .from('material_loans')
      .update({
        status: 'RETURNED',
        returnDate: new Date().toISOString(),
        returnedBy: operatorName
      })
      .in('id', loanIds);

    if (error) throw error;
  },

  deleteMaterialLoan: async (loanId: string) => {
    const { error } = await supabase
      .from('material_loans')
      .delete()
      .eq('id', loanId);

    if (error) throw error;
  },

  deleteMaterialLoansBulk: async (loanIds: string[]) => {
    const { error } = await supabase
      .from('material_loans')
      .delete()
      .in('id', loanIds);

    if (error) throw error;
  },

  getBackupData: async () => {
    const [config, users, people, items, reports, lockers, books, loans, copyRecords, copyConfigs] = await Promise.all([
      supabase.from('config').select('*'),
      supabase.from('users').select('*'),
      supabase.from('people').select('*'),
      supabase.from('items').select('*'),
      supabase.from('reports').select('*'),
      supabase.from('lockers').select('*'),
      supabase.from('books').select('*'),
      supabase.from('book_loans').select('*'),
      supabase.from('copy_records').select('*'),
      supabase.from('copy_configs').select('*')
    ]);

    return {
      config: config.data || [],
      users: users.data || [],
      people: people.data || [],
      items: items.data || [],
      reports: reports.data || [],
      lockers: lockers.data || [],
      books: books.data || [],
      loans: loans.data || [],
      copyRecords: copyRecords.data || [],
      copyConfigs: copyConfigs.data || [],
      exportDate: new Date().toISOString(),
      version: '1.0'
    };
  },

  // Copy Control
  getCopyConfig: async (campusId: string): Promise<CopyConfig | null> => {
    const { data, error } = await supabase
      .from('copy_configs')
      .select('*')
      .eq('campus_id', campusId)
      .maybeSingle();

    if (error) {
      console.error("Erro ao buscar config de cópias:", error);
      return null;
    }
    return data;
  },

  saveCopyConfig: async (config: CopyConfig) => {
    const { error } = await supabase
      .from('copy_configs')
      .upsert({
        campus_id: config.campus_id,
        setor_id: config.setor_id || null,
        start_day: config.start_day,
        end_day: config.end_day,
        updated_at: new Date().toISOString()
      });
    if (error) throw error;
  },

  getCampusConfig: async (campusId: string): Promise<{ material_email_notification: boolean } | null> => {
    const { data, error } = await supabase
      .from('campus_config')
      .select('material_email_notification')
      .eq('campus_id', campusId)
      .maybeSingle();
    if (error) {
      console.error("Erro ao buscar config do campus:", error);
      return null;
    }
    return data;
  },

  saveCampusConfig: async (campusId: string, material_email_notification: boolean) => {
    const { error } = await supabase
      .from('campus_config')
      .upsert({
        campus_id: campusId,
        material_email_notification,
        updated_at: new Date().toISOString()
      });
    if (error) throw error;
  },

  getCopyRecords: async (campusId: string, setorId?: string, startDate?: string, endDate?: string): Promise<CopyRecord[]> => {
    let query = supabase
      .from('copy_records')
      .select('*')
      .eq('campus_id', campusId)
      .order('date', { ascending: false });

    if (setorId) {
      query = query.eq('setor_id', setorId);
    }
    if (startDate) {
      query = query.gte('date', startDate);
    }
    if (endDate) {
      query = query.lte('date', endDate);
    }

    const { data: records, error } = await query;
    if (error) {
      console.error("Erro ao buscar registros de cópias:", error);
      return [];
    }

    // Manual join to get PersonType
    const matriculasIdList = Array.from(new Set((records || []).map(r => r.person_matricula).filter(Boolean)));
    const peopleMap: Record<string, string> = {};
    if (matriculasIdList.length > 0) {
      const { data: pData } = await supabase.from('people').select('matricula, type').in('matricula', matriculasIdList);
      if (pData) {
        pData.forEach(p => peopleMap[p.matricula] = p.type);
      }
    }

    return (records || []).map((record: any) => ({
      ...record,
      person_type: peopleMap[record.person_matricula],
      setor_id: record.setor_id
    }));
  },

  saveCopyRecord: async (record: Partial<CopyRecord>) => {
    const payload = {
      id: record.id || undefined,
      campus_id: record.campus_id,
      setor_id: record.setor_id || null,
      person_name: record.person_name,
      person_matricula: record.person_matricula,
      sector: record.sector,
      print_type: record.print_type,
      format: record.format || 'A4',
      color_mode: record.color_mode || 'MONO',
      quantity: record.quantity,
      date: record.date || new Date().toISOString(),
      operator_id: record.operator_id,
      printer_id: record.printer_id || null,
      is_adjustment: record.is_adjustment || false,
    };

    const { error } = await supabase.from('copy_records').upsert(payload);
    if (error) throw error;
  },

  deleteCopyRecord: async (id: string) => {
    const { error } = await supabase.from('copy_records').delete().eq('id', id);
    if (error) throw error;
  },

  syncCopiesToPrinterCounter: async (campusId: string, period: string): Promise<void> => {
    const config = await StorageService.getCopyConfig(campusId);
    const startDay = config?.start_day || 13;
    const endDay = config?.end_day || 12;
    const crossMonth = endDay < startDay;

    const [yearStr, monthStr] = period.split('-');
    const selMonth = parseInt(monthStr, 10) - 1;
    const selYear = parseInt(yearStr, 10);

    const endMonth = crossMonth ? selMonth + 1 : selMonth;
    const endYearCalc = crossMonth && selMonth === 11 ? selYear + 1 : selYear;
    const lastDayOfStartMonth = new Date(selYear, selMonth + 1, 0).getDate();
    const lastDayOfEndMonth = new Date(endYearCalc, endMonth + 1, 0).getDate();

    const startDate = new Date(selYear, selMonth, Math.min(startDay, lastDayOfStartMonth), 0, 0, 0).toISOString();
    const endDate = new Date(endYearCalc, endMonth, Math.min(endDay, lastDayOfEndMonth), 23, 59, 59).toISOString();

    const { data: copies } = await supabase
      .from('copy_records')
      .select('format, color_mode, quantity')
      .eq('campus_id', campusId)
      .gte('date', startDate)
      .lte('date', endDate);

    if (!copies || copies.length === 0) {
      const { data: existing } = await supabase
        .from('printer_counter_records')
        .select('id')
        .eq('campus_id', campusId)
        .eq('period', period)
        .is('printer_id', null)
        .eq('local_name', 'Controle de Cópias');

      if (existing && existing.length > 0) {
        for (const rec of existing) {
          await supabase.from('printer_counter_records').delete().eq('id', rec.id);
        }
      }
      return;
    }

    const groups: Record<string, number> = {};
    for (const c of copies) {
      const key = `${c.format}-${c.color_mode}`;
      groups[key] = (groups[key] || 0) + (c.quantity || 0);
    }

    const { data: existing } = await supabase
      .from('printer_counter_records')
      .select('id, format, color_mode')
      .eq('campus_id', campusId)
      .eq('period', period)
      .is('printer_id', null)
      .eq('local_name', 'Controle de Cópias');

    for (const [key, total] of Object.entries(groups)) {
      const [fmt, cm] = key.split('-') as ['A4'|'A3', 'MONO'|'POLI'];
      const match = (existing || []).find(e => e.format === fmt && e.color_mode === cm);
      if (match) {
        await supabase.from('printer_counter_records').update({ counter_curr: total, updated_at: new Date().toISOString() }).eq('id', match.id);
      } else {
        await supabase.from('printer_counter_records').insert({
          campus_id: campusId,
          period,
          printer_id: null,
          local_name: 'Controle de Cópias',
          format: fmt,
          color_mode: cm,
          counter_prev: 0,
          counter_curr: total,
          updated_at: new Date().toISOString()
        });
      }
    }

    if (existing) {
      for (const e of existing) {
        const key = `${e.format}-${e.color_mode}`;
        if (!groups[key]) {
          await supabase.from('printer_counter_records').delete().eq('id', e.id);
        }
      }
    }
  },

  reallocateCopiesToPrinter: async (campusId: string, period: string, printerId: string): Promise<void> => {
    const config = await StorageService.getCopyConfig(campusId);
    const startDay = config?.start_day || 13;
    const endDay = config?.end_day || 12;
    const crossMonth = endDay < startDay;

    const [yearStr, monthStr] = period.split('-');
    const selMonth = parseInt(monthStr, 10) - 1;
    const selYear = parseInt(yearStr, 10);

    const endMonth = crossMonth ? selMonth + 1 : selMonth;
    const endYearCalc = crossMonth && selMonth === 11 ? selYear + 1 : selYear;
    const lastDayOfStartMonth = new Date(selYear, selMonth + 1, 0).getDate();
    const lastDayOfEndMonth = new Date(endYearCalc, endMonth + 1, 0).getDate();

    const startDate = new Date(selYear, selMonth, Math.min(startDay, lastDayOfStartMonth), 0, 0, 0).toISOString();
    const endDate = new Date(endYearCalc, endMonth, Math.min(endDay, lastDayOfEndMonth), 23, 59, 59).toISOString();

    // 1. Vincular cópias sem printer_id à impressora selecionada
    const { error: updateErr } = await supabase
      .from('copy_records')
      .update({ printer_id: printerId })
      .eq('campus_id', campusId)
      .is('printer_id', null)
      .gte('date', startDate)
      .lte('date', endDate);

    if (updateErr) throw updateErr;

    // 2. Re-sincronizar contadores
    await StorageService.syncCopiesToPrinterCounter(campusId, period);
  },

  unlinkCopiesFromPrinter: async (campusId: string, period: string, printerId: string): Promise<void> => {
    const config = await StorageService.getCopyConfig(campusId);
    const startDay = config?.start_day || 13;
    const endDay = config?.end_day || 12;
    const crossMonth = endDay < startDay;

    const [yearStr, monthStr] = period.split('-');
    const selMonth = parseInt(monthStr, 10) - 1;
    const selYear = parseInt(yearStr, 10);

    const endMonth = crossMonth ? selMonth + 1 : selMonth;
    const endYearCalc = crossMonth && selMonth === 11 ? selYear + 1 : selYear;
    const lastDayOfStartMonth = new Date(selYear, selMonth + 1, 0).getDate();
    const lastDayOfEndMonth = new Date(endYearCalc, endMonth + 1, 0).getDate();

    const startDate = new Date(selYear, selMonth, Math.min(startDay, lastDayOfStartMonth), 0, 0, 0).toISOString();
    const endDate = new Date(endYearCalc, endMonth, Math.min(endDay, lastDayOfEndMonth), 23, 59, 59).toISOString();

    const { error } = await supabase
      .from('copy_records')
      .update({ printer_id: null })
      .eq('campus_id', campusId)
      .eq('printer_id', printerId)
      .gte('date', startDate)
      .lte('date', endDate);

    if (error) throw error;
    await StorageService.syncCopiesToPrinterCounter(campusId, period);
  },

  deleteCopyRecordsByPeriodAndPrinter: async (campusId: string, period: string, printerId: string | null): Promise<void> => {
    const config = await StorageService.getCopyConfig(campusId);
    const startDay = config?.start_day || 13;
    const endDay = config?.end_day || 12;
    const crossMonth = endDay < startDay;

    const [yearStr, monthStr] = period.split('-');
    const selMonth = parseInt(monthStr, 10) - 1;
    const selYear = parseInt(yearStr, 10);

    const endMonth = crossMonth ? selMonth + 1 : selMonth;
    const endYearCalc = crossMonth && selMonth === 11 ? selYear + 1 : selYear;
    const lastDayOfStartMonth = new Date(selYear, selMonth + 1, 0).getDate();
    const lastDayOfEndMonth = new Date(endYearCalc, endMonth + 1, 0).getDate();

    const startDate = new Date(selYear, selMonth, Math.min(startDay, lastDayOfStartMonth), 0, 0, 0).toISOString();
    const endDate = new Date(endYearCalc, endMonth, Math.min(endDay, lastDayOfEndMonth), 23, 59, 59).toISOString();

    let query = supabase
      .from('copy_records')
      .delete()
      .eq('campus_id', campusId)
      .gte('date', startDate)
      .lte('date', endDate);

    if (printerId) {
      query = query.eq('printer_id', printerId);
    } else {
      query = query.is('printer_id', null);
    }

    const { error } = await query;
    if (error) throw error;

    await StorageService.syncCopiesToPrinterCounter(campusId, period);
  },

  deleteCopyRecordsByPeriod: async (campusId: string, period: string): Promise<void> => {
    const config = await StorageService.getCopyConfig(campusId);
    const startDay = config?.start_day || 13;
    const endDay = config?.end_day || 12;
    const crossMonth = endDay < startDay;

    const [yearStr, monthStr] = period.split('-');
    const selMonth = parseInt(monthStr, 10) - 1;
    const selYear = parseInt(yearStr, 10);

    const endMonth = crossMonth ? selMonth + 1 : selMonth;
    const endYearCalc = crossMonth && selMonth === 11 ? selYear + 1 : selYear;
    const lastDayOfStartMonth = new Date(selYear, selMonth + 1, 0).getDate();
    const lastDayOfEndMonth = new Date(endYearCalc, endMonth + 1, 0).getDate();

    const startDate = new Date(selYear, selMonth, Math.min(startDay, lastDayOfStartMonth), 0, 0, 0).toISOString();
    const endDate = new Date(endYearCalc, endMonth, Math.min(endDay, lastDayOfEndMonth), 23, 59, 59).toISOString();

    const { error } = await supabase
      .from('copy_records')
      .delete()
      .eq('campus_id', campusId)
      .is('printer_id', null)
      .gte('date', startDate)
      .lte('date', endDate);

    if (error) throw error;
    await StorageService.syncCopiesToPrinterCounter(campusId, period);
  },

  linkCopyToPrinter: async (copyId: string, printerId: string | null): Promise<void> => {
    const { error } = await supabase
      .from('copy_records')
      .update({ printer_id: printerId })
      .eq('id', copyId);
    if (error) throw error;
  },

  getCopyRecordsByPeriod: async (campusId: string, period: string): Promise<CopyRecord[]> => {
    const config = await StorageService.getCopyConfig(campusId);
    const startDay = config?.start_day || 13;
    const endDay = config?.end_day || 12;
    const crossMonth = endDay < startDay;

    const [yearStr, monthStr] = period.split('-');
    const selMonth = parseInt(monthStr, 10) - 1;
    const selYear = parseInt(yearStr, 10);

    const endMonth = crossMonth ? selMonth + 1 : selMonth;
    const endYearCalc = crossMonth && selMonth === 11 ? selYear + 1 : selYear;
    const lastDayOfStartMonth = new Date(selYear, selMonth + 1, 0).getDate();
    const lastDayOfEndMonth = new Date(endYearCalc, endMonth + 1, 0).getDate();

    const startDate = new Date(selYear, selMonth, Math.min(startDay, lastDayOfStartMonth), 0, 0, 0).toISOString();
    const endDate = new Date(endYearCalc, endMonth, Math.min(endDay, lastDayOfEndMonth), 23, 59, 59).toISOString();

    const { data, error } = await supabase
      .from('copy_records')
      .select('*')
      .eq('campus_id', campusId)
      .gte('date', startDate)
      .lte('date', endDate);

    if (error) throw error;
    return data || [];
  },

  checkPersonAndPendencies: async (matricula: string, campusId?: string) => {
    // 1. Check if person exists globally in the 'people' table (bypassing RLS via RPC)
    const { data: rpcData, error: rpcError } = await supabase.rpc('check_person_exists_global', {
      p_matricula: matricula
    });

    if (rpcError) {
      console.warn("Falling back to direct query on people (likely RLS limited):", rpcError);
    }

    const globalPerson = rpcData?.[0] ? {
      matricula: matricula,
      name: rpcData[0].name,
      campus_id: rpcData[0].campus_id,
      type: rpcData[0].type,
      campuses: { name: rpcData[0].campus_name }
    } : null;

    // Se o RPC falhar por qualquer motivo (ex: não instalado ainda), tentamos a consulta normal (RLS limitada)
    let person = globalPerson;
    if (!person && !rpcError) {
      const { data } = await supabase
        .from('people')
        .select('*, campuses(name)')
        .eq('matricula', matricula)
        .maybeSingle();
      person = data;
    }

    // 2. Check for active book loans
    let bookLoansQuery = supabase
      .from('book_loans')
      .select('*')
      .eq('status', 'ACTIVE');
    
    if (person) {
      bookLoansQuery = bookLoansQuery.eq('person_matricula', matricula);
    } else {
      bookLoansQuery = bookLoansQuery.eq('person_matricula', matricula);
    }
    const { data: bookLoans } = await bookLoansQuery;

    // 3. Check for active material loans
    let materialLoansQuery = supabase
      .from('material_loans')
      .select('*')
      .eq('status', 'ACTIVE');
    
    if (person) {
      materialLoansQuery = materialLoansQuery.eq('personMatricula', matricula);
    } else {
      materialLoansQuery = materialLoansQuery.eq('personMatricula', matricula);
    }
    const { data: materialLoans } = await materialLoansQuery;

    // 4. Check for active locker loans (JSON field)
    let lockersQuery = supabase.from('lockers').select('*').not('current_loan', 'is', null);
    if (campusId) lockersQuery = lockersQuery.eq('campus_id', campusId);
    const { data: lockerData } = await lockersQuery;
    const activeLockerLoans = (lockerData || []).filter(l => l.current_loan?.registrationNumber === matricula);

    // 5. Check for active reserve key loans (in loan_history)
    let allLockersQuery = supabase.from('lockers').select('*');
    if (campusId) allLockersQuery = allLockersQuery.eq('campus_id', campusId);
    const { data: allLockerData } = await allLockersQuery;
    const reserveKeyLoans: any[] = [];
    (allLockerData || []).forEach(l => {
      (l.loan_history || []).forEach((loan: any) => {
        if (loan.registrationNumber === matricula && loan.loanType === 'reserve_key' && !loan.returnDate) {
          reserveKeyLoans.push({ ...loan, lockerNumber: l.number });
        }
      });
    });

    return {
      person,
      bookLoans: bookLoans || [],
      materialLoans: materialLoans || [],
      lockerLoans: activeLockerLoans.map(l => ({ ...l.current_loan, lockerNumber: l.number })),
      reserveKeyLoans,
      hasPendencies: (bookLoans?.length || 0) > 0 || (materialLoans?.length || 0) > 0 || activeLockerLoans.length > 0 || reserveKeyLoans.length > 0
    };
  },

  // Supply Distribution Methods
  getSupplies: async (campusId?: string, setorId?: string): Promise<Supply[]> => {
    let query = supabase.from('supplies').select('*').order('name', { ascending: true });
    if (campusId) query = query.eq('campus_id', campusId);
    if (setorId) query = query.eq('setor_id', setorId);
    const { data, error } = await query;
    if (error) throw error;
    return data || [];
  },

  saveSupply: async (supply: Partial<Supply>, operator_name?: string) => {
    const isNew = !supply.id;

    // Se estiver editando, verifica se a quantidade mudou para registrar o ajuste no histórico
    if (!isNew && supply.id) {
      const { data: existing } = await supabase
        .from('supplies')
        .select('quantity')
        .eq('id', supply.id)
        .single();

      if (existing && existing.quantity !== supply.quantity) {
        const delta = (supply.quantity || 0) - existing.quantity;
        await supabase.from('supply_restock_history').insert({
          supply_id: supply.id,
          campus_id: supply.campus_id,
          quantity_added: delta,
          operator_id: supply.operator_id || null,
          date: new Date().toISOString(),
          note: delta > 0 ? `Ajuste de Estoque (+${delta})` : `Ajuste de Estoque (${delta})`
        });
      }
    }

    const payload = {
      id: supply.id || undefined,
      campus_id: supply.campus_id,
      setor_id: supply.setor_id || null,
      name: supply.name,
      quantity: supply.quantity || 0,
      unit: supply.unit,
      low_stock_threshold: supply.low_stock_threshold,
      updated_at: new Date().toISOString()
    };
    const { data: upserted, error } = await supabase.from('supplies').upsert(payload).select().single();
    if (error) throw error;

    // Register initial stock as a restock history entry when creating a new supply with quantity > 0
    if (isNew && (supply.quantity || 0) > 0 && upserted) {
      await supabase.from('supply_restock_history').insert({
        supply_id: upserted.id,
        campus_id: supply.campus_id,
        quantity_added: supply.quantity,
        operator_id: supply.operator_id || null,
        date: new Date().toISOString(),
        note: 'Entrada'
      });
    }
  },

  deleteSupply: async (id: string) => {
    const { error } = await supabase.from('supplies').delete().eq('id', id);
    if (error) throw error;
  },

  getSupplyRecords: async (campusId?: string, setorId?: string, startDate?: string, endDate?: string): Promise<SupplyRecord[]> => {
    let query = supabase.from('supply_records').select('*').order('date', { ascending: false });
    if (campusId) query = query.eq('campus_id', campusId);
    if (setorId) query = query.eq('setor_id', setorId);
    if (startDate) query = query.gte('date', startDate);
    if (endDate) query = query.lte('date', endDate);
    
    const { data, error } = await query;
    if (error) throw error;
    return data || [];
  },

  saveSupplyRecord: async (record: Partial<SupplyRecord>) => {
    // 1. Get current supply to check quantity
    const { data: supply, error: sError } = await supabase
      .from('supplies')
      .select('quantity')
      .eq('id', record.item_id)
      .single();

    if (sError) throw sError;
    if (!supply) throw new Error("Insumo não encontrado.");
    
    const newQuantity = supply.quantity - (record.quantity || 0);
    if (newQuantity < 0) {
      throw new Error(`Estoque insuficiente. Disponível: ${supply.quantity}`);
    }

    // 2. Insert record
    const payload = {
      id: record.id || undefined,
      campus_id: record.campus_id,
      setor_id: record.setor_id || null,
      person_name: record.person_name,
      person_matricula: record.person_matricula,
      environment: record.environment,
      sector: record.sector,
      item_id: record.item_id,
      quantity: record.quantity,
      date: record.date || new Date().toISOString(),
      operator_id: record.operator_id
    };

    const { error: rError } = await supabase.from('supply_records').insert(payload);
    if (rError) throw rError;

    // 3. Update supply quantity
    const { error: uError } = await supabase
      .from('supplies')
      .update({ quantity: newQuantity, updated_at: new Date().toISOString() })
      .eq('id', record.item_id);

    if (uError) throw uError;
  },

  cancelSupplyRecord: async (id: string, operatorName: string) => {
    // 1. Get record
    const { data: record } = await supabase.from('supply_records').select('*').eq('id', id).single();
    if (!record || record.cancelled_at) return;

    // 2. Restore stock
    const { data: supply } = await supabase.from('supplies').select('quantity').eq('id', record.item_id).single();
    if (supply) {
      await supabase.from('supplies')
        .update({ quantity: supply.quantity + record.quantity, updated_at: new Date().toISOString() })
        .eq('id', record.item_id);
    }

    // 3. Update record with cancellation info
    const { error } = await supabase.from('supply_records').update({
      cancelled_at: new Date().toISOString(),
      cancelled_by: operatorName
    }).eq('id', id);
    if (error) throw error;
  },

  importPersonGlobal: async (matricula: string, newCampusId: string) => {
    const { error } = await supabase.rpc('import_person_to_campus', {
      p_matricula: matricula,
      p_new_campus_id: newCampusId
    });
    if (error) throw error;
  },

  restockSupply: async (restock: Partial<SupplyRestock>) => {
    // 1. Get current supply
    const { data: supply } = await supabase
      .from('supplies')
      .select('quantity')
      .eq('id', restock.supply_id)
      .single();

    if (!supply) throw new Error("Insumo não encontrado.");

    const newQuantity = (supply.quantity || 0) + (restock.quantity_added || 0);

    // 2. Insert into history
    const { error: hError } = await supabase.from('supply_restock_history').insert({
      supply_id: restock.supply_id,
      campus_id: restock.campus_id,
      setor_id: restock.setor_id || null,
      quantity_added: restock.quantity_added,
      operator_id: restock.operator_id,
      date: restock.date || new Date().toISOString()
    });
    if (hError) throw hError;

    // 3. Update supply quantity
    const { error: uError } = await supabase
      .from('supplies')
      .update({ quantity: newQuantity, updated_at: new Date().toISOString() })
      .eq('id', restock.supply_id);

    if (uError) throw uError;
  },

  getRestockHistory: async (campusId?: string, setorId?: string): Promise<SupplyRestock[]> => {
    let query = supabase.from('supply_restock_history').select('*').order('date', { ascending: false });
    if (campusId) query = query.eq('campus_id', campusId);
    if (setorId) query = query.eq('setor_id', setorId);
    
    const { data, error } = await query;
    if (error) throw error;
    return (data as SupplyRestock[]) || [];
  },

  cancelRestockRecord: async (id: string, operatorName: string) => {
    // 1. Get record
    const { data: record } = await supabase.from('supply_restock_history').select('*').eq('id', id).single();
    if (!record || record.cancelled_at) return;

    // 2. Restore stock (reverse the restock)
    const { data: supply } = await supabase.from('supplies').select('quantity').eq('id', record.supply_id).single();
    if (supply) {
      const newQuantity = Math.max(0, supply.quantity - record.quantity_added);
      await supabase.from('supplies')
        .update({ quantity: newQuantity, updated_at: new Date().toISOString() })
        .eq('id', record.supply_id);
    }

    // 3. Update record with cancellation info
    const { error } = await supabase.from('supply_restock_history').update({
      cancelled_at: new Date().toISOString(),
      cancelled_by: operatorName
    }).eq('id', id);
    if (error) throw error;
  },

  adjustSupplyQuantity: async (supplyId: string, campusId: string, newTotal: number, operatorId: string, operatorName: string, setorId?: string) => {
    // 1. Get current supply
    const { data: supply } = await supabase.from('supplies').select('quantity').eq('id', supplyId).single();
    if (!supply) throw new Error("Insumo não encontrado.");

    const currentQuantity = supply.quantity || 0;
    const delta = newTotal - currentQuantity;
    if (delta === 0) return;

    // 2. Insert into history as adjustment
    const { error: hError } = await supabase.from('supply_restock_history').insert({
      supply_id: supplyId,
      campus_id: campusId,
      setor_id: setorId || null,
      quantity_added: delta,
      operator_id: operatorId,
      date: new Date().toISOString(),
      note: delta > 0 ? `Ajuste de Estoque (+${delta})` : `Ajuste de Estoque (${delta})`
    });
    if (hError) throw hError;

    // 3. Update supply quantity
    const { error: uError } = await supabase.from('supplies').update({
      quantity: newTotal,
      updated_at: new Date().toISOString()
    }).eq('id', supplyId);
    if (uError) throw uError;
  },

  // Student Notifications
  getNotifications: async (campusId?: string, setorId?: string): Promise<StudentNotification[]> => {
    // Permanently delete expired soft-deletes (>24h)
    const expiryThreshold = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
    await supabase
      .from('student_notifications')
      .delete()
      .not('deleted_at', 'is', null)
      .lt('deleted_at', expiryThreshold);

    let query = supabase
      .from('student_notifications')
      .select('*, notification_types(*)')
      .order('date', { ascending: false })
      .order('time', { ascending: false });
    if (campusId) query = query.eq('campus_id', campusId);
    if (setorId) query = query.eq('setor_id', setorId);

    const { data, error } = await query;
    if (error) throw error;

    return (data || []).map((d: any) => {
      const typeIds: string[] = Array.isArray(d.notification_type_ids)
        ? d.notification_type_ids.filter((id: unknown) => Boolean(id))
        : [];
      const legacyTypeId = d.notification_type_id ? String(d.notification_type_id) : null;

      return {
        id: d.id,
        campus_id: d.campus_id,
        setor_id: d.setor_id,
        date: d.date,
        time: d.time,
        student_matricula: d.student_matricula,
        student_name: d.student_name,
        period: d.period,
        class_name: d.class_name,
        notification_type_ids: typeIds.length > 0 ? typeIds : (legacyTypeId ? [legacyTypeId] : []),
        selected_subtypes: d.selected_subtypes || [],
        justification: d.justification,
        teacher_referral: d.teacher_referral,
        teacher_name: d.teacher_name,
        operator_id: d.operator_id,
        operator_name: d.operator_name,
        operator_matricula: d.operator_matricula,
        updated_by: d.updated_by,
        updated_by_name: d.updated_by_name,
        updated_by_matricula: d.updated_by_matricula,
        updated_at: d.updated_at,
        out_of_hours: d.out_of_hours,
        mobile_use: d.mobile_use,
        no_uniform: d.no_uniform,
        no_sneakers: d.no_sneakers,
        deleted_at: d.deleted_at,
        deleted_by: d.deleted_by,
        deleted_by_name: d.deleted_by_name,
        deleted_by_matricula: d.deleted_by_matricula,
        deleted_justification: d.deleted_justification,
        created_at: d.created_at
      };
    });
  },

  saveNotification: async (notification: Partial<StudentNotification>) => {
    const { error } = await supabase.from('student_notifications').upsert(buildStudentNotificationPayload(notification));
    if (error) throw error;
  },

  saveNotificationsBulk: async (notifications: Partial<StudentNotification>[]) => {
    if (notifications.length === 0) return;
    const payloads = notifications.map(buildStudentNotificationPayload).map(({ id, ...payload }) => payload);
    const { error } = await supabase.from('student_notifications').insert(payloads);
    if (error) throw error;
  },

  softDeleteNotification: async (id: string, userId: string, userName: string, userMatricula: string, justification: string) => {
    const { error } = await supabase
      .from('student_notifications')
      .update({
        deleted_at: new Date().toISOString(),
        deleted_by: userId,
        deleted_by_name: userName,
        deleted_by_matricula: userMatricula,
        deleted_justification: justification
      })
      .eq('id', id);
    if (error) throw error;
  },

  cancelDeleteNotification: async (id: string) => {
    const { error } = await supabase
      .from('student_notifications')
      .update({
        deleted_at: null,
        deleted_by: null,
        deleted_by_name: null,
        deleted_by_matricula: null,
        deleted_justification: null
      })
      .eq('id', id);
    if (error) throw error;
  },

  deleteNotificationExpired: async (id: string) => {
    const { error } = await supabase.from('student_notifications').delete().eq('id', id);
    if (error) throw error;
  },

  forceDeleteNotification: async (id: string) => {
    const { error } = await supabase.from('student_notifications').delete().eq('id', id);
    if (error) throw error;
  },

  // Notification Types
  getNotificationTypes: async (campusId?: string, setorId?: string): Promise<NotificationType[]> => {
    let query = supabase
      .from('notification_types')
      .select('*')
      .order('name', { ascending: true });
    if (campusId) query = query.eq('campus_id', campusId);
    if (setorId) query = query.eq('setor_id', setorId);

    const { data, error } = await query;
    if (error) throw error;
    return (data || []).map((d: any) => ({
      ...d,
      setor_id: d.setor_id,
      subtypes: d.subtypes || []
    }));
  },

  saveNotificationType: async (type: Partial<NotificationType>) => {
    const payload: any = {
      name: type.name,
      color: type.color || 'red',
      etep_threshold: type.etep_threshold ?? 3,
      subtypes: type.subtypes || [],
      campus_id: type.campus_id || null,
      setor_id: type.setor_id || null,
    };
    if (type.id) payload.id = type.id;

    const { error } = await supabase.from('notification_types').upsert(payload);
    if (error) throw error;
  },

  deleteNotificationType: async (id: string) => {
    const { error } = await supabase.from('notification_types').delete().eq('id', id);
    if (error) throw error;
  },

  // Teacher Attendance & Schedules
  getTeacherSchedules: async (campusId?: string): Promise<TeacherSchedule[]> => {
    let query = supabase.from('teacher_schedules').select('*').order('class_name', { ascending: true }).order('period', { ascending: true });
    if (campusId) query = query.eq('campus_id', campusId);
    const { data, error } = await query;
    if (error) throw error;
    return data || [];
  },

  saveTeacherSchedule: async (schedule: TeacherSchedule) => {
    const { error } = await supabase.from('teacher_schedules').upsert({
      id: schedule.id || undefined,
      campus_id: schedule.campus_id,
      class_name: schedule.class_name,
      subject: schedule.subject,
      teacher_name: schedule.teacher_name,
      day_of_week: schedule.day_of_week,
      period: schedule.period,
      periods: schedule.periods,
      shorthand: schedule.shorthand,
      start_time: schedule.start_time,
      end_time: schedule.end_time,
      room: schedule.room
    });
    if (error) throw error;
  },

  deleteTeacherSchedule: async (id: string) => {
    const { error } = await supabase.from('teacher_schedules').delete().eq('id', id);
    if (error) throw error;
  },

  getTeacherAttendance: async (campusId: string | undefined, date: string): Promise<TeacherAttendance[]> => {
    let query = supabase.from('teacher_attendance').select('*').eq('date', date);
    if (campusId) query = query.eq('campus_id', campusId);
    
    const { data, error } = await query;
    if (error) throw error;
    return data || [];
  },

  saveTeacherAttendance: async (attendance: TeacherAttendance): Promise<TeacherAttendance> => {
    const { data, error } = await supabase.from('teacher_attendance').upsert({
      id: attendance.id || undefined,
      campus_id: attendance.campus_id,
      schedule_id: attendance.schedule_id,
      period: attendance.period,
      date: attendance.date,
      status: attendance.status,
      substitute_name: attendance.substitute_name,
      observation: attendance.observation,
      operator_id: attendance.operator_id
    }, { onConflict: 'schedule_id, date, period' }).select().single();
    if (error) throw error;
    return data;
  },

  deleteTeacherAttendance: async (id: string) => {
    const { error } = await supabase.from('teacher_attendance').delete().eq('id', id);
    if (error) throw error;
  },

  // Teacher Classes
  getTeacherClasses: async (campusId?: string): Promise<TeacherClass[]> => {
    let query = supabase.from('teacher_classes').select('*');
    if (campusId) query = query.eq('campus_id', campusId);
    const { data, error } = await query.order('name');
    if (error) throw error;
    return data || [];
  },

  saveTeacherClass: async (teacherClass: TeacherClass) => {
    if (teacherClass.id) {
      const { data, error } = await supabase
        .from('teacher_classes')
        .update({
          name: teacherClass.name,
          room: teacherClass.room || null
        })
        .eq('id', teacherClass.id)
        .select()
        .single();
      if (error) throw error;
      return data;
    } else {
      const { data, error } = await supabase
        .from('teacher_classes')
        .upsert(teacherClass, { onConflict: 'campus_id,name' })
        .select()
        .single();
      if (error) throw error;
      return data;
    }
  },

  deleteTeacherClass: async (id: string) => {
    const { error } = await supabase.from('teacher_classes').delete().eq('id', id);
    if (error) throw error;
  },

  getTeacherAttendanceByDateRange: async (campusId: string | undefined, startDate: string, endDate: string): Promise<TeacherAttendance[]> => {
    let query = supabase
      .from('teacher_attendance')
      .select('*')
      .gte('date', startDate)
      .lte('date', endDate)
      .order('date', { ascending: false });
    if (campusId) query = query.eq('campus_id', campusId);
    const { data, error } = await query;
    if (error) throw error;
    return data || [];
  },

  hasTeacherAttendance: async (scheduleId: string): Promise<boolean> => {
    const { data, error } = await supabase
      .from('teacher_attendance')
      .select('id')
      .eq('schedule_id', scheduleId)
      .limit(1);
    if (error) throw error;
    return !!(data && data.length > 0);
  },

  // Teacher Planned Absences
  getTeacherPlannedAbsences: async (campusId?: string): Promise<TeacherPlannedAbsence[]> => {
    let query = supabase.from('teacher_planned_absences').select('*');
    if (campusId) query = query.eq('campus_id', campusId);
    const { data, error } = await query.order('date', { ascending: true });
    if (error) throw error;
    return data || [];
  },

  getTeacherPlannedAbsencesByDateRange: async (campusId: string | undefined, startDate: string, endDate: string): Promise<TeacherPlannedAbsence[]> => {
    let query = supabase
      .from('teacher_planned_absences')
      .select('*')
      .gte('date', startDate)
      .lte('date', endDate)
      .order('date', { ascending: true });
    if (campusId) query = query.eq('campus_id', campusId);
    const { data, error } = await query;
    if (error) throw error;
    return data || [];
  },

  saveTeacherPlannedAbsence: async (absence: TeacherPlannedAbsence): Promise<TeacherPlannedAbsence> => {
    const payload: any = {
      campus_id: absence.campus_id,
      teacher_name: absence.teacher_name,
      date: absence.date,
      schedule_id: absence.schedule_id,
      period: absence.period,
      status: absence.status,
      substitute_name: absence.substitute_name || null,
      observation: absence.observation || null,
      operator_id: absence.operator_id
    };
    payload.id = absence.id || crypto.randomUUID();
    payload.created_at = absence.created_at || new Date().toISOString();

    const { data, error } = await supabase.from('teacher_planned_absences').upsert(payload, { onConflict: 'id' }).select().single();
    if (error) throw error;
    return data;
  },

  deleteTeacherPlannedAbsence: async (id: string) => {
    const { error } = await supabase.from('teacher_planned_absences').delete().eq('id', id);
    if (error) throw error;
  },

  // Teacher Reposições
  getTeacherReposicoes: async (campusId?: string): Promise<TeacherReposicao[]> => {
    let query = supabase.from('teacher_reposicoes').select('*');
    if (campusId) query = query.eq('campus_id', campusId);
    const { data, error } = await query.order('date', { ascending: false });
    if (error) throw error;
    return data || [];
  },

  saveTeacherReposicao: async (reposicao: TeacherReposicao) => {
    const payload: any = {
      campus_id: reposicao.campus_id,
      attendance_id: reposicao.attendance_id || null,
      planned_absence_id: reposicao.planned_absence_id || null,
      schedule_id: reposicao.schedule_id,
      date: reposicao.date,
      period: reposicao.period,
      teacher_name: reposicao.teacher_name,
      class_name: reposicao.class_name,
      subject: reposicao.subject,
      status: reposicao.status,
      makeup_date: reposicao.makeup_date || null,
      makeup_period: reposicao.makeup_period || null,
      observation: reposicao.observation || null,
      operator_id: reposicao.operator_id
    };
    payload.id = reposicao.id || crypto.randomUUID();
    payload.created_at = reposicao.created_at || new Date().toISOString();

    const { error } = await supabase.from('teacher_reposicoes').upsert(payload);
    if (error) throw error;
  },

  deleteTeacherReposicao: async (id: string) => {
    const { error } = await supabase.from('teacher_reposicoes').delete().eq('id', id);
    if (error) throw error;
  },

  // Room Bookings
  getRoomBookings: async (campusId?: string, setorId?: string): Promise<RoomBooking[]> => {
    let query = supabase.from('room_bookings').select('*');
    if (campusId) query = query.eq('campus_id', campusId);
    if (setorId) query = query.eq('setor_id', setorId);
    const { data, error } = await query.order('start_date', { ascending: false });
    if (error) throw error;
    return data || [];
  },

  saveRoomBooking: async (booking: RoomBooking): Promise<void> => {
    const payload: any = {
      campus_id: booking.campus_id,
      setor_id: booking.setor_id || null,
      room_name: booking.room_name,
      teacher_name: booking.teacher_name || null,
      event_title: booking.event_title,
      booking_type: booking.booking_type,
      start_date: booking.start_date,
      end_date: booking.end_date,
      recurrence_type: booking.recurrence_type,
      recurrence_days: booking.recurrence_days || null,
      periods: booking.periods,
      observation: booking.observation || null,
      operator_id: booking.operator_id
    };
    if (booking.id) {
      payload.id = booking.id;
    }
    const { error } = await supabase.from('room_bookings').upsert(payload);
    if (error) throw error;
  },

  deleteRoomBooking: async (id: string): Promise<void> => {
    const { error } = await supabase.from('room_bookings').delete().eq('id', id);
    if (error) throw error;
  },

  deleteTeacherReposicaoByAttendance: async (attendanceId: string) => {
    const { error } = await supabase.from('teacher_reposicoes').delete().eq('attendance_id', attendanceId);
    if (error) throw error;
  },

  deleteTeacherReposicaoByPlannedAbsence: async (plannedAbsenceId: string) => {
    const { error } = await supabase.from('teacher_reposicoes').delete().eq('planned_absence_id', plannedAbsenceId);
    if (error) throw error;
  },

  logChargeSent: async (params: {
    loan_id: string;
    material_id: string;
    person_email: string;
    person_name: string;
    triggered_by_name: string;
    triggered_by_email?: string;
    campus_id?: string;
    setor_id?: string;
  }) => {
    const { error } = await supabase.from('charge_history').insert({
      loan_id: params.loan_id,
      material_id: params.material_id,
      person_email: params.person_email,
      person_name: params.person_name,
      triggered_by_name: params.triggered_by_name,
      triggered_by_email: params.triggered_by_email,
      campus_id: params.campus_id,
      setor_id: params.setor_id || null,
    });
    if (error) {
      console.error("Erro ao registrar envio de lembrete:", error);
      throw error;
    }
  },

  getChargeHistory: async (loanId: string): Promise<import('../types-materiais').ChargeHistory[]> => {
    const { data, error } = await supabase
      .from('charge_history')
      .select('*')
      .eq('loan_id', loanId)
      .order('sent_at', { ascending: false });
    if (error) {
      console.error("Erro ao buscar historico de lembretes:", error);
      return [];
    }
    return data || [];
  },

  getPersonEmail: async (matricula: string): Promise<string | null> => {
    const { data, error } = await supabase
      .from('people')
      .select('email')
      .eq('matricula', matricula)
      .maybeSingle();
    if (error) {
      console.error("Erro ao buscar email da pessoa:", error);
      return null;
    }
    return data?.email || null;
  },

  updatePersonEmail: async (matricula: string, email: string) => {
    const { error } = await supabase
      .from('people')
      .update({ email })
      .eq('matricula', matricula);
    if (error) throw error;
  },

  previewUserEmailSync: async (): Promise<{ userId: string; matricula: string; name: string; currentEmail: string; proposedEmail: string }[]> => {
    const { data: users, error: usersError } = await supabase
      .from('users')
      .select('id, matricula, name, email')
      .like('email', '%@sistema.local');

    if (usersError) throw usersError;
    if (!users || users.length === 0) return [];

    const matriculas = users.map(u => u.matricula);

    const { data: people, error: peopleError } = await supabase
      .from('people')
      .select('matricula, email')
      .in('matricula', matriculas)
      .not('email', 'is', null)
      .neq('email', '');

    if (peopleError) throw peopleError;

    const emailMap: Record<string, string> = {};
    if (people) {
      people.forEach(p => { emailMap[p.matricula] = p.email; });
    }

    return users
      .filter(u => emailMap[u.matricula])
      .map(u => ({
        userId: u.id,
        matricula: u.matricula,
        name: u.name,
        currentEmail: u.email || '',
        proposedEmail: emailMap[u.matricula],
      }));
  },

  applyEmailSync: async (items: { userId: string; proposedEmail: string }[]): Promise<{ updated: number; errors: number }> => {
    let updated = 0;
    let errors = 0;

    for (const item of items) {
      const { error } = await supabase
        .from('users')
        .update({ email: item.proposedEmail })
        .eq('id', item.userId);
      if (!error) updated++;
      else errors++;
    }

    return { updated, errors };
  },

  // ── Printer NF ────────────────────────────────────────────────────────────

  getPrinterCounterRecords: async (campusId: string, period: string): Promise<PrinterCounterRecord[]> => {
    const { data, error } = await supabase
      .from('printer_counter_records')
      .select('*')
      .eq('campus_id', campusId)
      .eq('period', period)
      .order('serial_number', { ascending: true });
    if (error) throw error;
    return data || [];
  },

  savePrinterCounterRecord: async (record: Partial<PrinterCounterRecord>): Promise<PrinterCounterRecord> => {
    const payload = {
      ...record,
      updated_at: new Date().toISOString(),
    };
    const { data, error } = await supabase
      .from('printer_counter_records')
      .upsert(payload)
      .select()
      .single();
    if (error) throw error;
    return data;
  },

  deletePrinterCounterRecord: async (id: string): Promise<void> => {
    const { error } = await supabase
      .from('printer_counter_records')
      .delete()
      .eq('id', id);
    if (error) throw error;
  },

  getPrinterBillingConfig: async (campusId: string): Promise<PrinterBillingConfig | null> => {
    const { data, error } = await supabase
      .from('printer_billing_configs')
      .select('*')
      .eq('campus_id', campusId)
      .maybeSingle();
    if (error) throw error;
    return data;
  },

  savePrinterBillingConfig: async (config: PrinterBillingConfig): Promise<void> => {
    const franchiseKeys: (keyof PrinterBillingConfig)[] = [
      'a4_mono_franchise','a4_mono_excess_franchise',
      'a4_poli_franchise','a4_poli_excess_franchise',
      'a3_mono_franchise','a3_mono_excess_franchise',
      'a3_poli_franchise','a3_poli_excess_franchise',
    ];
    const priceKeys: (keyof PrinterBillingConfig)[] = [
      'a4_mono_price_franchise','a4_mono_price_excess',
      'a4_poli_price_franchise','a4_poli_price_excess',
      'a3_mono_price_franchise','a3_mono_price_excess',
      'a3_poli_price_franchise','a3_poli_price_excess',
    ];
    const payload: Record<string, any> = { ...config, updated_at: new Date().toISOString() };
    for (const k of franchiseKeys) {
      if (k in payload) payload[k] = Math.round(Number(payload[k]) || 0);
    }
    for (const k of priceKeys) {
      if (k in payload) payload[k] = parseFloat(String(payload[k])) || 0;
    }
    const { error } = await supabase
      .from('printer_billing_configs')
      .upsert(payload, { onConflict: 'campus_id' });
    if (error) throw error;
  },

  getPrinterRegistry: async (campusId: string): Promise<PrinterRegistry[]> => {
    const { data, error } = await supabase
      .from('printer_registry')
      .select('*')
      .eq('campus_id', campusId)
      .eq('active', true)
      .order('local_name', { ascending: true });
    if (error) throw error;
    return data || [];
  },

  savePrinterRegistry: async (printer: Partial<PrinterRegistry>): Promise<PrinterRegistry> => {
    const payload = {
      ...printer,
      updated_at: new Date().toISOString(),
    };
    const { data, error } = await supabase
      .from('printer_registry')
      .upsert(payload)
      .select()
      .single();
    if (error) throw error;
    return data;
  },

  deletePrinterRegistry: async (id: string): Promise<void> => {
    // Soft delete ou hard delete? Vamos de soft delete para manter integridade das chaves estrangeiras
    const { error } = await supabase
      .from('printer_registry')
      .update({ active: false, updated_at: new Date().toISOString() })
      .eq('id', id);
    if (error) throw error;
  },

  verifyLocalCredentials: async (matricula: string, pass: string): Promise<User | null> => {
    const cleanMatricula = matricula ? matricula.trim() : '';
    const cleanPass = pass ? pass.trim() : '';
    if (!cleanMatricula || !cleanPass) return null;

    try {
      const { data: userData, error } = await supabase
        .from('users')
        .select('*')
        .eq('matricula', cleanMatricula)
        .maybeSingle();

      if (!error && userData) {
        const hashed = await StorageService.hashPassword(cleanPass);
        if (hashed === userData.password) {
          return userData as User;
        }
      }
    } catch (e) {
      console.error("[verifyLocalCredentials] Erro:", e);
    }

    return null;
  },
};
