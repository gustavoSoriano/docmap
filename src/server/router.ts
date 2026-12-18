import { graphHandler } from '../graph/handler.ts';
import { createNotesHandler } from './handlers/notes.ts';
import { categoriesHandler } from '../categories/handler.ts';
import { createSystemHandler } from './handlers/system.ts';
import { skillsUiHandler } from '../skills/handler.ts';
import { macrosHandler } from '../macros/handler.ts';
import { projectsHandler } from '../projects/handler.ts';
import { tasksHandler } from '../tasks/handler.ts';
import { mocksHandler } from '../mocks/handler.ts';
import { favoritesHandler } from '../favorites/handler.ts';
import { podcastsHandler } from '../podcasts/handler.ts';
import { createCanvasHandler } from '../canvas/handler.ts';
import { trilhasHandler } from '../trilhas/handler.ts';
import { agentChatsHandler } from '../agentchats/handler.ts';
import { createDebugHandler } from '../debug/handler.ts';
import { monitorsHandler } from '../monitors/handler.ts';
import { studyHandler } from '../study/handler.ts';
import { sourcesHandler } from '../sources/handler.ts';
import { voiceHandler } from '../voice/handler.ts';
import { headlessHandler } from '../headless/handler.ts';
import { tagsHandler } from '../tags/handler.ts';
import { serveIndex } from './handlers/ui.ts';
import { notFound } from './response.ts';
import { isLoopbackHost } from './security.ts';
import type { HandlerDeps } from './types.ts';

export const createRouter = (deps: HandlerDeps) => {
  const graph = graphHandler(deps.kv);
  const notes = createNotesHandler(deps);
  const categories = categoriesHandler(deps);
  const system = createSystemHandler(deps);
  const skills = skillsUiHandler(deps.kv);
  const macros = macrosHandler(deps.kv);
  const projects = projectsHandler(deps.kv);
  const tasks = tasksHandler(deps.kv);
  const mocks = mocksHandler(deps.kv);
  const favorites = favoritesHandler(deps.kv);
  const podcasts = podcastsHandler(deps.kv);
  const canvas = createCanvasHandler(deps);
  const trilhas = trilhasHandler(deps.kv);
  const monitors = monitorsHandler(deps.kv, 'ui');
  const study = studyHandler('ui');
  const sources = sourcesHandler(deps.kv, 'ui');
  const voice = voiceHandler('ui');
  const agentChats = agentChatsHandler(deps.kv);
  const debug = createDebugHandler();
  const tags = tagsHandler(deps.kv, 'ui');
  return (req: Request): Response | Promise<Response> => {
    const url = new URL(req.url);
    const { pathname } = url;

    // Defesa em profundidade (DNS rebinding): só aceita Host de loopback.
    if (!isLoopbackHost(req.headers.get('host'))) {
      return new Response('Forbidden', { status: 403 });
    }

    if (pathname === '/') return serveIndex();
    if (pathname === '/debug' || pathname.startsWith('/debug/')) {
      return debug(req, url);
    }
    if (pathname.startsWith('/headless')) return headlessHandler(req, url);
    if (pathname === '/graph') return graph(req, url);
    if (pathname === '/tags' || pathname.startsWith('/tags/')) {
      return tags(req, url);
    }
    if (pathname.startsWith('/notes')) return notes(req, url);
    if (pathname.startsWith('/categories')) return categories(req, url);
    if (pathname.startsWith('/system')) return system(req, url);
    if (pathname.startsWith('/skills')) return skills(req, url);
    if (pathname.startsWith('/macros')) return macros(req, url);
    if (pathname.startsWith('/projects')) return projects(req, url);
    if (pathname.startsWith('/tasks')) return tasks(req, url);
    if (pathname.startsWith('/mocks')) return mocks(req, url);
    if (pathname.startsWith('/favorites')) return favorites(req, url);
    if (pathname.startsWith('/podcasts')) return podcasts(req, url);
    if (pathname.startsWith('/canvas')) return canvas(req, url);
    if (pathname.startsWith('/trilhas')) return trilhas(req, url);
    if (pathname.startsWith('/agentchats')) return agentChats(req, url);
    if (pathname.startsWith('/monitors')) return monitors(req, url);
    if (pathname.startsWith('/study')) return study(req, url);
    if (pathname === '/sources' || pathname.startsWith('/sources/')) {
      return sources(req, url);
    }
    if (pathname === '/voice' || pathname.startsWith('/voice/')) {
      return voice(req, url);
    }

    return notFound();
  };
};
