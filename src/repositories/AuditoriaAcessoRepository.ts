import { AppDataSource, DatabaseClient } from '../config/DatabaseClient';
import { AuditoriaAcessoModel } from '../models/AuditoriaAcessoModel';
import { AuditoriaExclusaoIpModel } from '../models/AuditoriaExclusaoIpModel';

export interface RegistroAcessoInput {
  visitanteHash: string;
  ipHash?: string | null;
  sessaoId?: string | null;
  idUsuario?: string | null;
  rota: string;
  tipoEvento?: string;
  slugAgenda?: string | null;
  origemCanal: string;
  utmSource?: string | null;
  utmMedium?: string | null;
  utmCampaign?: string | null;
  utmContent?: string | null;
  referrerHost?: string | null;
  dispositivo: 'mobile' | 'tablet' | 'desktop' | 'bot';
  navegador?: string | null;
  pais?: string | null;
  cidade?: string | null;
  isBot: boolean;
  isInterno?: boolean;
}

export interface ResumoAuditoriaAcesso {
  periodoDias: number;
  kpis: {
    acessosHoje: number;
    visitantesUnicosHoje: number;
    acessosPeriodo: number;
    visitantesUnicosPeriodo: number;
    sessoesPeriodo: number;
    acessosLandingPeriodo: number;
    visitantesUnicosLandingPeriodo: number;
    acessosAgendasPublicasPeriodo: number;
    novosCadastrosPeriodo: number;
    taxaConversaoCadastroPct: number;
    botsFiltradosPeriodo: number;
    internosFiltradosPeriodo: number;
  };
  porDia: Array<{ data: string; acessos: number; visitantesUnicos: number }>;
  porCanal: Array<{ canal: string; acessos: number; visitantesUnicos: number }>;
  porCampanha: Array<{
    utmSource: string;
    utmMedium: string;
    utmCampaign: string;
    acessos: number;
    visitantesUnicos: number;
  }>;
  porPagina: Array<{ rota: string; acessos: number; visitantesUnicos: number }>;
  porDispositivo: Array<{ dispositivo: string; acessos: number; visitantesUnicos: number }>;
  acessosRecentes: Array<{
    id: string;
    createdAt: string;
    rota: string;
    origemCanal: string;
    utmCampaign: string | null;
    referrerHost: string | null;
    dispositivo: string;
    navegador: string | null;
    pais: string | null;
    cidade: string | null;
  }>;
}

export class AuditoriaAcessoRepository {
  private repo() {
    return DatabaseClient.getRepository(AuditoriaAcessoModel);
  }

  private exclusaoRepo() {
    return DatabaseClient.getRepository(AuditoriaExclusaoIpModel);
  }

  public async registrar(input: RegistroAcessoInput): Promise<void> {
    const registro = this.repo().create({
      visitanteHash: input.visitanteHash,
      ipHash: input.ipHash || null,
      sessaoId: input.sessaoId || null,
      idUsuario: input.idUsuario || null,
      rota: input.rota,
      tipoEvento: input.tipoEvento || 'pageview',
      slugAgenda: input.slugAgenda || null,
      origemCanal: input.origemCanal || 'direto',
      utmSource: input.utmSource || null,
      utmMedium: input.utmMedium || null,
      utmCampaign: input.utmCampaign || null,
      utmContent: input.utmContent || null,
      referrerHost: input.referrerHost || null,
      dispositivo: input.dispositivo,
      navegador: input.navegador || null,
      pais: input.pais || null,
      cidade: input.cidade || null,
      isBot: input.isBot,
      isInterno: Boolean(input.isInterno)
    });
    await this.repo().save(registro);
  }

  public async ipEstaExcluido(ipHash: string): Promise<boolean> {
    if (!ipHash) return false;
    const count = await this.exclusaoRepo().count({ where: { ipHash } });
    return count > 0;
  }

  public async listarExclusoesIp(): Promise<
    Array<{ id: string; ipMascarado: string; rotulo: string; createdAt: string }>
  > {
    const itens = await this.exclusaoRepo().find({ order: { createdAt: 'DESC' } });
    return itens.map((item) => ({
      id: item.id,
      ipMascarado: item.ipMascarado,
      rotulo: item.rotulo,
      createdAt: item.createdAt instanceof Date ? item.createdAt.toISOString() : String(item.createdAt)
    }));
  }

  public async adicionarExclusaoIp(params: {
    ipHash: string;
    ipMascarado: string;
    rotulo: string;
    visitanteHashRetroativo?: string | null;
  }): Promise<{ id: string; acessosHistoricosOcultados: number }> {
    const existente = await this.exclusaoRepo().findOne({ where: { ipHash: params.ipHash } });
    let idRegistro: string;

    if (existente) {
      existente.rotulo = params.rotulo || existente.rotulo;
      existente.ipMascarado = params.ipMascarado || existente.ipMascarado;
      await this.exclusaoRepo().save(existente);
      idRegistro = existente.id;
    } else {
      const novo = this.exclusaoRepo().create({
        ipHash: params.ipHash,
        ipMascarado: params.ipMascarado,
        rotulo: params.rotulo || 'Minha estrutura / escritório'
      });
      const salvo = await this.exclusaoRepo().save(novo);
      idRegistro = salvo.id;
    }

    // Marca retroativamente acessos já registrados deste mesmo IP e/ou navegador como tráfego interno
    let ocultados = 0;
    const resIp = await AppDataSource.query(
      `UPDATE auditoria_acesso SET is_interno = TRUE WHERE ip_hash = $1 AND is_interno = FALSE RETURNING id`,
      [params.ipHash]
    );
    ocultados += Array.isArray(resIp) ? resIp.length : 0;

    if (params.visitanteHashRetroativo) {
      const resVis = await AppDataSource.query(
        `UPDATE auditoria_acesso SET is_interno = TRUE WHERE visitante_hash = $1 AND is_interno = FALSE RETURNING id`,
        [params.visitanteHashRetroativo]
      );
      ocultados += Array.isArray(resVis) ? resVis.length : 0;
    }

    return { id: idRegistro, acessosHistoricosOcultados: ocultados };
  }

  public async marcarVisitanteComoInterno(visitanteHash: string): Promise<number> {
    if (!visitanteHash) return 0;
    const res = await AppDataSource.query(
      `UPDATE auditoria_acesso SET is_interno = TRUE WHERE visitante_hash = $1 AND is_interno = FALSE RETURNING id`,
      [visitanteHash]
    );
    return Array.isArray(res) ? res.length : 0;
  }

  public async removerExclusaoIp(id: string): Promise<boolean> {
    const res = await this.exclusaoRepo().delete({ id });
    return Boolean(res.affected && res.affected > 0);
  }

  public async obterResumo(diasBruto = 30): Promise<ResumoAuditoriaAcesso> {
    const dias = [1, 7, 30, 90].includes(diasBruto) ? diasBruto : Math.max(1, Math.min(90, Math.floor(diasBruto || 30)));

    const [
      hojeRows,
      periodoRows,
      filtradosRows,
      cadastrosRows,
      porDiaRows,
      porCanalRows,
      porCampanhaRows,
      porPaginaRows,
      porDispositivoRows,
      recentesRows
    ] = await Promise.all([
      // 1. Acessos humanos externos de HOJE (fuso America/Sao_Paulo)
      AppDataSource.query(
        `
        SELECT
          COUNT(*)::int AS acessos,
          COUNT(DISTINCT visitante_hash)::int AS visitantes_unicos
        FROM auditoria_acesso
        WHERE is_bot = FALSE
          AND is_interno = FALSE
          AND (created_at AT TIME ZONE 'America/Sao_Paulo')::date = (NOW() AT TIME ZONE 'America/Sao_Paulo')::date
        `
      ),

      // 2. Consolidado do período selecionado (últimos N dias, somente visitantes reais externos)
      AppDataSource.query(
        `
        SELECT
          COUNT(*)::int AS acessos,
          COUNT(DISTINCT visitante_hash)::int AS visitantes_unicos,
          COUNT(DISTINCT COALESCE(sessao_id, visitante_hash))::int AS sessoes,
          COUNT(*) FILTER (WHERE rota = '/')::int AS acessos_landing,
          COUNT(DISTINCT visitante_hash) FILTER (WHERE rota = '/')::int AS visitantes_landing,
          COUNT(*) FILTER (WHERE rota LIKE '/agendar/%' OR slug_agenda IS NOT NULL)::int AS acessos_agendas
        FROM auditoria_acesso
        WHERE is_bot = FALSE
          AND is_interno = FALSE
          AND created_at >= NOW() - ($1::int * INTERVAL '1 day')
        `,
        [dias]
      ),

      // 3. Total de acessos de robôs e da estrutura interna filtrados no período
      AppDataSource.query(
        `
        SELECT
          COUNT(*) FILTER (WHERE is_bot = TRUE)::int AS total_bots,
          COUNT(*) FILTER (WHERE is_bot = FALSE AND is_interno = TRUE)::int AS total_internos
        FROM auditoria_acesso
        WHERE created_at >= NOW() - ($1::int * INTERVAL '1 day')
        `,
        [dias]
      ),

      // 4. Novos cadastros reais no mesmo período para taxa de conversão
      AppDataSource.query(
        `
        SELECT COUNT(*)::int AS novos_cadastros
        FROM usuario_cliente
        WHERE created_at >= NOW() - ($1::int * INTERVAL '1 day')
        `,
        [dias]
      ),

      // 5. Série diária (preenche os últimos N dias)
      AppDataSource.query(
        `
        WITH serie AS (
          SELECT generate_series(
            ((NOW() AT TIME ZONE 'America/Sao_Paulo')::date - ($1::int - 1)),
            (NOW() AT TIME ZONE 'America/Sao_Paulo')::date,
            INTERVAL '1 day'
          )::date AS dia
        ),
        agg AS (
          SELECT
            (created_at AT TIME ZONE 'America/Sao_Paulo')::date AS dia,
            COUNT(*)::int AS acessos,
            COUNT(DISTINCT visitante_hash)::int AS visitantes_unicos
          FROM auditoria_acesso
          WHERE is_bot = FALSE
            AND is_interno = FALSE
            AND (created_at AT TIME ZONE 'America/Sao_Paulo')::date >= ((NOW() AT TIME ZONE 'America/Sao_Paulo')::date - ($1::int - 1))
          GROUP BY 1
        )
        SELECT
          TO_CHAR(s.dia, 'YYYY-MM-DD') AS data,
          COALESCE(a.acessos, 0)::int AS acessos,
          COALESCE(a.visitantes_unicos, 0)::int AS visitantes_unicos
        FROM serie s
        LEFT JOIN agg a ON a.dia = s.dia
        ORDER BY s.dia ASC
        `,
        [dias]
      ),

      // 6. Por canal de origem
      AppDataSource.query(
        `
        SELECT
          origem_canal AS canal,
          COUNT(*)::int AS acessos,
          COUNT(DISTINCT visitante_hash)::int AS visitantes_unicos
        FROM auditoria_acesso
        WHERE is_bot = FALSE
          AND is_interno = FALSE
          AND created_at >= NOW() - ($1::int * INTERVAL '1 day')
        GROUP BY origem_canal
        ORDER BY visitantes_unicos DESC, acessos DESC
        LIMIT 12
        `,
        [dias]
      ),

      // 7. Por campanha UTM
      AppDataSource.query(
        `
        SELECT
          COALESCE(utm_source, origem_canal) AS utm_source,
          COALESCE(utm_medium, '-') AS utm_medium,
          COALESCE(utm_campaign, '(sem campanha)') AS utm_campaign,
          COUNT(*)::int AS acessos,
          COUNT(DISTINCT visitante_hash)::int AS visitantes_unicos
        FROM auditoria_acesso
        WHERE is_bot = FALSE
          AND is_interno = FALSE
          AND created_at >= NOW() - ($1::int * INTERVAL '1 day')
          AND (utm_source IS NOT NULL OR utm_campaign IS NOT NULL)
        GROUP BY 1, 2, 3
        ORDER BY visitantes_unicos DESC, acessos DESC
        LIMIT 20
        `,
        [dias]
      ),

      // 8. Páginas mais acessadas
      AppDataSource.query(
        `
        SELECT
          rota,
          COUNT(*)::int AS acessos,
          COUNT(DISTINCT visitante_hash)::int AS visitantes_unicos
        FROM auditoria_acesso
        WHERE is_bot = FALSE
          AND is_interno = FALSE
          AND created_at >= NOW() - ($1::int * INTERVAL '1 day')
        GROUP BY rota
        ORDER BY acessos DESC
        LIMIT 15
        `,
        [dias]
      ),

      // 9. Por dispositivo
      AppDataSource.query(
        `
        SELECT
          dispositivo,
          COUNT(*)::int AS acessos,
          COUNT(DISTINCT visitante_hash)::int AS visitantes_unicos
        FROM auditoria_acesso
        WHERE is_bot = FALSE
          AND is_interno = FALSE
          AND created_at >= NOW() - ($1::int * INTERVAL '1 day')
        GROUP BY dispositivo
        ORDER BY visitantes_unicos DESC
        `,
        [dias]
      ),

      // 10. Últimos 20 acessos humanos externos
      AppDataSource.query(
        `
        SELECT
          id,
          created_at,
          rota,
          origem_canal,
          utm_campaign,
          referrer_host,
          dispositivo,
          navegador,
          pais,
          cidade
        FROM auditoria_acesso
        WHERE is_bot = FALSE
          AND is_interno = FALSE
        ORDER BY created_at DESC
        LIMIT 20
        `
      )
    ]);

    const hoje = hojeRows[0] || {};
    const periodo = periodoRows[0] || {};
    const filtrados = filtradosRows[0] || {};
    const cadastros = cadastrosRows[0] || {};

    const visitantesUnicosPeriodo = Number(periodo.visitantes_unicos || 0);
    const visitantesUnicosLandingPeriodo = Number(periodo.visitantes_landing || 0);
    const novosCadastrosPeriodo = Number(cadastros.novos_cadastros || 0);
    const baseConversao = visitantesUnicosLandingPeriodo > 0 ? visitantesUnicosLandingPeriodo : visitantesUnicosPeriodo;
    const taxaConversaoCadastroPct =
      baseConversao > 0 ? Number(((novosCadastrosPeriodo / baseConversao) * 100).toFixed(1)) : 0;

    return {
      periodoDias: dias,
      kpis: {
        acessosHoje: Number(hoje.acessos || 0),
        visitantesUnicosHoje: Number(hoje.visitantes_unicos || 0),
        acessosPeriodo: Number(periodo.acessos || 0),
        visitantesUnicosPeriodo,
        sessoesPeriodo: Number(periodo.sessoes || 0),
        acessosLandingPeriodo: Number(periodo.acessos_landing || 0),
        visitantesUnicosLandingPeriodo,
        acessosAgendasPublicasPeriodo: Number(periodo.acessos_agendas || 0),
        novosCadastrosPeriodo,
        taxaConversaoCadastroPct,
        botsFiltradosPeriodo: Number(filtrados.total_bots || 0),
        internosFiltradosPeriodo: Number(filtrados.total_internos || 0)
      },
      porDia: (porDiaRows || []).map((r: any) => ({
        data: String(r.data),
        acessos: Number(r.acessos || 0),
        visitantesUnicos: Number(r.visitantes_unicos || 0)
      })),
      porCanal: (porCanalRows || []).map((r: any) => ({
        canal: String(r.canal || 'direto'),
        acessos: Number(r.acessos || 0),
        visitantesUnicos: Number(r.visitantes_unicos || 0)
      })),
      porCampanha: (porCampanhaRows || []).map((r: any) => ({
        utmSource: String(r.utm_source || '-'),
        utmMedium: String(r.utm_medium || '-'),
        utmCampaign: String(r.utm_campaign || '-'),
        acessos: Number(r.acessos || 0),
        visitantesUnicos: Number(r.visitantes_unicos || 0)
      })),
      porPagina: (porPaginaRows || []).map((r: any) => ({
        rota: String(r.rota || '/'),
        acessos: Number(r.acessos || 0),
        visitantesUnicos: Number(r.visitantes_unicos || 0)
      })),
      porDispositivo: (porDispositivoRows || []).map((r: any) => ({
        dispositivo: String(r.dispositivo || 'desktop'),
        acessos: Number(r.acessos || 0),
        visitantesUnicos: Number(r.visitantes_unicos || 0)
      })),
      acessosRecentes: (recentesRows || []).map((r: any) => ({
        id: String(r.id),
        createdAt: r.created_at instanceof Date ? r.created_at.toISOString() : String(r.created_at),
        rota: String(r.rota || '/'),
        origemCanal: String(r.origem_canal || 'direto'),
        utmCampaign: r.utm_campaign ? String(r.utm_campaign) : null,
        referrerHost: r.referrer_host ? String(r.referrer_host) : null,
        dispositivo: String(r.dispositivo || 'desktop'),
        navegador: r.navegador ? String(r.navegador) : null,
        pais: r.pais ? String(r.pais) : null,
        cidade: r.cidade ? String(r.cidade) : null
      }))
    };
  }
}
