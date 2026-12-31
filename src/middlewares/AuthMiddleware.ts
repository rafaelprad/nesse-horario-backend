import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { UsuarioRepository } from '../repositories/UsuarioRepository';

export interface AuthenticatedUser {
  id: string;
  nome: string;
  email: string;
  perfil: string;
  idProprietario?: string | null;
}

export interface AuthenticatedRequest extends Request {
  user?: AuthenticatedUser;
  authToken?: string;
}

const usuarioRepo = new UsuarioRepository();

export class AuthMiddleware {
  public static authenticate = async (
    req: AuthenticatedRequest,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const authHeader = req.headers.authorization || '';
      if (!authHeader.startsWith('Bearer ')) {
        res.status(401).json({ sucesso: false, mensagem: 'Token de autenticação não fornecido.' });
        return;
      }

      const token = authHeader.slice(7).trim();
      const secret = process.env.JWT_SECRET || 'NesseHor@rio#JWT2026*';

      let decoded: AuthenticatedUser;
      try {
        decoded = jwt.verify(token, secret, { algorithms: ['HS256'] }) as AuthenticatedUser;
      } catch (_err) {
        res.status(401).json({ sucesso: false, mensagem: 'Sessão inválida ou expirada.' });
        return;
      }

      const ativo = await usuarioRepo.tokenEstaAtivo(decoded.id, token);
      if (!ativo) {
        res.status(401).json({ sucesso: false, mensagem: 'Token revogado ou expirado. Faça login novamente.' });
        return;
      }

      req.user = decoded;
      req.authToken = token;
      next();
    } catch (err) {
      console.error('❌ Erro no AuthMiddleware:', err);
      res.status(500).json({ sucesso: false, mensagem: 'Erro interno na validação de sessão.' });
    }
  };

  public static authenticateOptional = async (
    req: AuthenticatedRequest,
    _res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const authHeader = req.headers.authorization || '';
      if (!authHeader.startsWith('Bearer ')) {
        next();
        return;
      }
      const token = authHeader.slice(7).trim();
      const secret = process.env.JWT_SECRET || 'NesseHor@rio#JWT2026*';
      try {
        const decoded = jwt.verify(token, secret, { algorithms: ['HS256'] }) as AuthenticatedUser;
        const ativo = await usuarioRepo.tokenEstaAtivo(decoded.id, token);
        if (ativo) {
          req.user = decoded;
          req.authToken = token;
        }
      } catch {
        // segue como visitante anônimo sem bloquear rota pública
      }
      next();
    } catch {
      next();
    }
  };

  public static requireRole = (...rolesPermitidas: string[]) => {
    const permitidasNorm = rolesPermitidas.map((r) => r.toLowerCase());
    return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
      const perfilAtual = String(req.user?.perfil || '').toLowerCase();
      if (!permitidasNorm.includes(perfilAtual)) {
        res.status(403).json({
          sucesso: false,
          mensagem: 'Acesso negado para o perfil atual.'
        });
        return;
      }
      next();
    };
  };
}
