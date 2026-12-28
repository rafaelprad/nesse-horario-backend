import serverless from 'serverless-http';
import { APIGatewayEvent, Context } from 'aws-lambda';
import app from './server';
import { DatabaseClient } from './config/DatabaseClient';

let isDbInitialized = false;
const serverlessHandler = serverless(app);

export const handler = async (event: APIGatewayEvent, context: Context) => {
  context.callbackWaitsForEmptyEventLoop = false;

  if (!isDbInitialized) {
    try {
      if (process.env.DATABASE_URL || process.env.DB_HOST) {
        await DatabaseClient.initialize();
        isDbInitialized = true;
      }
    } catch (err) {
      console.error('❌ Falha ao inicializar banco no Lambda handler:', err);
    }
  }

  return await serverlessHandler(event, context);
};

export default handler;
