import type { ReactNode } from 'react';
import { ArrowLeft, FileText, Shield } from 'lucide-react';
import { EagleLogo } from '../../shared/ui';

interface LegalLayoutProps {
  icon: ReactNode;
  eyebrow: string;
  title: string;
  updatedAt: string;
  crossLinkHref: string;
  crossLinkLabel: string;
  children: ReactNode;
}

function LegalLayout({
  icon,
  eyebrow,
  title,
  updatedAt,
  crossLinkHref,
  crossLinkLabel,
  children,
}: LegalLayoutProps) {
  return (
    <div className="min-h-screen bg-canvas text-ink-primary px-4 py-8 sm:px-6 sm:py-12">
      <div className="w-full max-w-3xl mx-auto space-y-6">
        <header className="flex items-center justify-between gap-4">
          <a
            href="/"
            className="inline-flex items-center gap-2 text-[13px] text-ink-secondary hover:text-ink-strong transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Voltar ao portal</span>
          </a>
          <EagleLogo size={22} />
        </header>

        <main className="rounded-[28px] bg-surface border border-white/[0.06] p-6 sm:p-10 space-y-8">
          <div className="space-y-3 border-b border-white/[0.06] pb-6">
            <div className="inline-flex items-center gap-2.5 text-accent">
              <span className="inline-flex items-center justify-center w-9 h-9 rounded-2xl bg-white/[0.04] border border-white/[0.08]">
                {icon}
              </span>
              <span className="text-[12px] font-medium uppercase tracking-widest">
                {eyebrow}
              </span>
            </div>
            <h1 className="text-[26px] sm:text-[32px] font-normal text-ink-strong tracking-tight leading-tight">
              {title}
            </h1>
            <p className="text-[13px] text-ink-secondary">
              Última atualização: {updatedAt}
            </p>
          </div>

          <div className="space-y-6 text-[14px] text-ink-secondary leading-relaxed">
            {children}
          </div>

          <footer className="pt-6 border-t border-white/[0.06] flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-[13px]">
            <a
              href="/"
              className="inline-flex items-center gap-2 text-ink-strong hover:text-accent transition-colors font-medium"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Voltar ao portal</span>
            </a>
            <a
              href={crossLinkHref}
              className="text-ink-secondary hover:text-ink-strong underline underline-offset-4 transition-colors"
            >
              {crossLinkLabel}
            </a>
          </footer>
        </main>
      </div>
    </div>
  );
}

function LegalSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-2">
      <h2 className="text-[16px] font-medium text-ink-strong">{title}</h2>
      {children}
    </section>
  );
}

export function PrivacyPolicyPage() {
  return (
    <LegalLayout
      icon={<Shield className="w-4 h-4" />}
      eyebrow="Privacidade & LGPD"
      title="Política de Privacidade"
      updatedAt="9 de dezembro de 2026"
      crossLinkHref="/termos"
      crossLinkLabel="Ler Termos de Uso"
    >
      <LegalSection title="1. Controlador e canal de contato">
        <p>
          Esta Política de Privacidade descreve como a <strong className="text-ink-strong font-medium">Eagle Digital House</strong>{' '}
          trata os dados pessoais no Portal do Cliente, acessível em{' '}
          <a
            href="https://portal.eagledigitalhouse.com"
            className="text-ink-strong underline underline-offset-4 hover:text-accent"
          >
            https://portal.eagledigitalhouse.com
          </a>
          . Em caso de dúvidas ou solicitações sobre seus dados, entre em contato pelo e-mail{' '}
          <a
            href="mailto:lucas@eagledigitalhouse.com"
            className="text-ink-strong underline underline-offset-4 hover:text-accent"
          >
            lucas@eagledigitalhouse.com
          </a>
          .
        </p>
      </LegalSection>

      <LegalSection title="2. Dados pessoais tratados">
        <p>Tratamos apenas os dados necessários para autenticação e operação do portal:</p>
        <ul className="list-disc pl-5 space-y-1.5">
          <li>
            <strong className="text-ink-strong font-medium">Dados de identificação e conta:</strong> nome, endereço de
            e-mail e foto de perfil (quando você opta por entrar com sua conta Google).
          </li>
          <li>
            <strong className="text-ink-strong font-medium">Dados de uso do portal:</strong> informações operacionais
            vinculadas à sua marca, como projetos, aprovações de entregas, calendário editorial, arquivos, mensagens
            trocadas nas conversas e faturas/documentos financeiros.
          </li>
        </ul>
      </LegalSection>

      <LegalSection title="3. Login com Google e Uso Limitado">
        <p>
          Ao utilizar o botão &ldquo;Continuar com Google&rdquo;, solicitamos exclusivamente os escopos{' '}
          <code className="text-ink-strong">openid</code>, <code className="text-ink-strong">email</code> e{' '}
          <code className="text-ink-strong">profile</code> para autenticar sua identidade e criar ou vincular sua conta
          no portal.
        </p>
        <p>
          O uso e a transferência de informações recebidas das APIs do Google pelo Portal do Cliente seguem a{' '}
          <strong className="text-ink-strong font-medium">
            Política de Dados do Usuário dos Serviços de API do Google
          </strong>{' '}
          (<em>Google API Services User Data Policy</em>), incluindo os requisitos de{' '}
          <strong className="text-ink-strong font-medium">Uso Limitado</strong> (<em>Limited Use</em>).
        </p>
      </LegalSection>

      <LegalSection title="4. Compartilhamento e operadores técnicos">
        <p>
          Não vendemos, alugamos nem compartilhamos dados pessoais com terceiros para fins publicitários ou de marketing.
          Operadores e serviços técnicos estritamente necessários — como infraestrutura de hospedagem e envio de
          e-mails transacionais — tratam dados apenas para viabilizar o funcionamento do portal, sob obrigações de
          confidencialidade e segurança.
        </p>
      </LegalSection>

      <LegalSection title="5. Armazenamento, cookies e retenção">
        <p>
          Os dados são armazenados no servidor próprio do portal (Supabase self-hosted). Utilizamos cookies e{' '}
          <code className="text-ink-strong">localStorage</code> exclusivamente para manter sua sessão autenticada,
          preferências de interface (como tema e marca ativa) e fluxo de convites, sem qualquer rastreamento
          publicitário.
        </p>
        <p>
          Os dados são mantidos enquanto sua conta ou o contrato de prestação de serviços estiver ativo e pelos prazos
          legais ou regulatórios aplicáveis após o encerramento.
        </p>
      </LegalSection>

      <LegalSection title="6. Segurança">
        <p>
          Adotamos medidas técnicas e organizacionais para proteger suas informações, incluindo criptografia em trânsito
          (HTTPS/TLS) e suporte a autenticação em duas etapas (2FA/TOTP), opcional ou obrigatória conforme a política
          de acesso da conta.
        </p>
      </LegalSection>

      <LegalSection title="7. Seus direitos na LGPD e revogação do acesso Google">
        <p>
          Nos termos da Lei Geral de Proteção de Dados (Lei nº 13.709/2018), você pode solicitar a confirmação da
          existência de tratamento, acesso, correção de dados incompletos ou desatualizados, anonimização, bloqueio ou
          eliminação de dados desnecessários, portabilidade, eliminação de dados tratados com consentimento, informação
          sobre compartilhamento e revogação de consentimento enviando um e-mail para{' '}
          <a
            href="mailto:lucas@eagledigitalhouse.com"
            className="text-ink-strong underline underline-offset-4 hover:text-accent"
          >
            lucas@eagledigitalhouse.com
          </a>
          .
        </p>
        <p>
          Caso tenha entrado com o Google, você também pode revogar o acesso do portal a qualquer momento diretamente na
          sua <strong className="text-ink-strong font-medium">Conta Google &gt; Segurança &gt; Acesso de terceiros</strong>.
        </p>
      </LegalSection>
    </LegalLayout>
  );
}

export function TermsOfUsePage() {
  return (
    <LegalLayout
      icon={<FileText className="w-4 h-4" />}
      eyebrow="Termos & Condições"
      title="Termos de Uso"
      updatedAt="9 de dezembro de 2026"
      crossLinkHref="/privacidade"
      crossLinkLabel="Ler Política de Privacidade"
    >
      <LegalSection title="1. Objeto do portal">
        <p>
          Estes Termos de Uso regulam o acesso e a utilização do Portal do Cliente da{' '}
          <strong className="text-ink-strong font-medium">Eagle Digital House</strong> (
          <a
            href="https://portal.eagledigitalhouse.com"
            className="text-ink-strong underline underline-offset-4 hover:text-accent"
          >
            https://portal.eagledigitalhouse.com
          </a>
          ), ambiente destinado ao acompanhamento de projetos, aprovações de materiais, calendário, resultados,
          conversas, arquivos e informações financeiras entre a Eagle Digital House e seus clientes.
        </p>
      </LegalSection>

      <LegalSection title="2. Cadastro e convites">
        <p>
          O acesso ao portal ocorre mediante cadastro autorizado ou aceitação de convite enviado para uma marca/workspace
          específico. Você se compromete a fornecer informações verdadeiras e manter seus dados de contato atualizados.
        </p>
      </LegalSection>

      <LegalSection title="3. Responsabilidades da conta">
        <p>
          Você é responsável pela guarda e confidencialidade de suas credenciais de acesso (e-mail, senha ou conta
          Google vinculada) e por toda atividade realizada em sua conta. Recomendamos fortemente a ativação e manutenção
          da autenticação em duas etapas (2FA/TOTP). Em caso de suspeita de acesso indevido, notifique imediatamente a
          Eagle Digital House.
        </p>
      </LegalSection>

      <LegalSection title="4. Uso aceitável">
        <p>
          É vedado utilizar o portal para fins ilícitos, tentar contornar controles de segurança, acessar dados de outras
          marcas sem autorização, enviar códigos maliciosos ou comprometer a disponibilidade e a integridade da
          plataforma.
        </p>
      </LegalSection>

      <LegalSection title="5. Propriedade intelectual dos materiais">
        <p>
          Os materiais criativos, relatórios, documentos e arquivos disponibilizados no portal respeitam os direitos de
          propriedade intelectual previstos no contrato de prestação de serviços celebrado entre a Eagle Digital House e
          o respectivo cliente. O software, a marca e a interface do portal pertencem à Eagle Digital House.
        </p>
      </LegalSection>

      <LegalSection title="6. Disponibilidade e suporte">
        <p>
          Empregamos esforços contínuos para manter o portal disponível e seguro, podendo realizar janelas de manutenção
          técnica ou atualizações programadas. O suporte relacionado ao acesso e à operação é prestado pelos canais
          oficiais da equipe e pelo e-mail{' '}
          <a
            href="mailto:lucas@eagledigitalhouse.com"
            className="text-ink-strong underline underline-offset-4 hover:text-accent"
          >
            lucas@eagledigitalhouse.com
          </a>
          .
        </p>
      </LegalSection>

      <LegalSection title="7. Limitação de responsabilidade">
        <p>
          Na extensão permitida pela legislação aplicável, a Eagle Digital House não se responsabiliza por indisponibilidades
          temporárias decorrentes de falhas de conexão do usuário, serviços externos de terceiros ou uso em desacordo
          com estes Termos.
        </p>
      </LegalSection>

      <LegalSection title="8. Encerramento e alterações">
        <p>
          O acesso ao portal pode ser suspenso ou encerrado ao término da relação contratual, por solicitação do titular
          ou em caso de violação destes Termos. Estes Termos podem ser atualizados periodicamente, passando a vigorar a
          partir de sua publicação nesta página com a respectiva data de revisão.
        </p>
      </LegalSection>

      <LegalSection title="9. Lei aplicável, foro e contato">
        <p>
          Estes Termos são regidos pelas leis da República Federativa do Brasil. Eventuais controvérsias serão dirimidas
          no foro eleito no contrato de prestação de serviços entre as partes. Para qualquer comunicação, escreva para{' '}
          <a
            href="mailto:lucas@eagledigitalhouse.com"
            className="text-ink-strong underline underline-offset-4 hover:text-accent"
          >
            lucas@eagledigitalhouse.com
          </a>
          .
        </p>
      </LegalSection>
    </LegalLayout>
  );
}
