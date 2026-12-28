import { Response } from 'express';
import { AuthenticatedRequest } from '../middlewares/AuthMiddleware';
import { SyncRepository, SyncPushPayload } from '../repositories/SyncRepository';

const syncRepo = new SyncRepository();

export class SyncController {
  public static async pull(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user?.id) {
        res.status(401).json({ sucesso: false, mensagem: 'Não autenticado.' });
        return;
      }
      const since = typeof req.query.since === 'string' ? req.query.since : undefined;
      const items = await syncRepo.pull(req.user.id, since);
      res.json({
        sucesso: true,
        serverTime: new Date().toISOString(),
        items
      });
    } catch (err) {
      console.error('❌ Erro no sync pull:', err);
      res.status(500).json({ sucesso: false, mensagem: 'Erro interno ao sincronizar dados.' });
    }
  }

  public static async push(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user?.id) {
        res.status(401).json({ sucesso: false, mensagem: 'Não autenticado.' });
        return;
      }
      const items: SyncPushPayload[] = Array.isArray(req.body?.items) ? req.body.items : [];
      const resultado = await syncRepo.pushLww(req.user.id, items);
      res.json({
        sucesso: true,
        serverTime: new Date().toISOString(),
        ...resultado
      });
    } catch (err) {
      console.error('❌ Erro no sync push:', err);
      res.status(500).json({ sucesso: false, mensagem: 'Erro interno ao enviar alterações.' });
    }
  }
}
