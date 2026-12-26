-- Chave do assistente São Piozinho (Gemini), configurada pela tela como as demais.
alter table app.config drop constraint config_chave_check;
alter table app.config add constraint config_chave_check check (chave in ('URL_PUBLICA','GOOGLE_CLIENT_ID','GOOGLE_CLIENT_SECRET',
  'GOOGLE_DOMINIO','ENTRA_TENANT_ID','ENTRA_CLIENT_ID','ENTRA_CLIENT_SECRET','SSO_OBRIGATORIO_ADMIN','CONTA_EMERGENCIA',
  'SMTP_HOST','SMTP_PORT','SMTP_USER','SMTP_SENHA','SMTP_DE','GEMINI_API_KEY','GEMINI_MODELO'));
