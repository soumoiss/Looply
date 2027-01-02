// Entrada do serviço de notificações: o endereço de sempre e a porta interna, que só a linha direta alcança.
import { WorkerEntrypoint } from "cloudflare:workers";
import { avisaChat, avisaLiga, avisaJogo, guardaMesa } from "./android-push-worker.mjs";
export { default } from "./android-push-worker.mjs";
export class Interno extends WorkerEntrypoint {
  chat(p) { return avisaChat(this.env, p); }
  liga(p) { return avisaLiga(this.env, p); }
  jogo(p) { return avisaJogo(this.env, p); }
  mesa(p) { return guardaMesa(this.env, p); }
}
