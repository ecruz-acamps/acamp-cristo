-- Mensagem do cartão da ficha online (copiar ou mandar pelo WhatsApp). Em branco usa o texto padrão.
alter table app.acampamento add column mensagem_cartao text check (length(mensagem_cartao) <= 3000);
grant update (mensagem_cartao) on app.acampamento to acamp_app;
