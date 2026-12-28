import { Request, Response, NextFunction } from 'express';

const SUSPICIOUS_PATTERNS = [/(\bunion\b.*\bselect\b)/i, /(;\s*drop\s+table)/i, /(<script\b)/i];

export const InputValidationMiddleware = (
  req: Request,
  res: Response,
  next: NextFunction
): void => {
  const queryStr = JSON.stringify(req.query || {});
  for (const regex of SUSPICIOUS_PATTERNS) {
    if (regex.test(queryStr)) {
      res.status(400).json({
        sucesso: false,
        mensagem: 'Parâmetros de requisição inválidos.'
      });
      return;
    }
  }
  next();
};
